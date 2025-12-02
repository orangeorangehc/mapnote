/**
 * utils/db.js - 云数据库工具类
 * 
 * 功能说明：
 * 1. 封装微信云数据库的常用操作
 * 2. 提供景点、用户、评论、收藏、标记、打卡、帖子等数据的CRUD操作
 * 3. 处理云存储文件的临时URL转换
 * 4. 提供降级方案，当云数据库不可用时使用本地存储
 */

/**
 * 检查云开发是否可用
 * @returns {Boolean} 云开发是否可用
 */
function isCloudAvailable() {
  return !!(wx.cloud && typeof wx.cloud.database === 'function')
}

// 数据库实例和命令对象（延迟初始化）
let db = null
let _ = null

/**
 * 延迟初始化数据库，避免在 App 启动早期（wx.cloud.init 之前）就调用而失败
 * @returns {Object|null} 数据库实例，不可用时返回null
 */
function ensureDB() {
  if (!db && isCloudAvailable()) {
    try {
      db = wx.cloud.database()
      _ = db.command  // 数据库命令对象，用于查询条件
    } catch (err) {
      console.error('云数据库初始化失败:', err)
    }
  }
  return db
}

/**
 * 获取云存储文件的临时访问URL映射
 * 将云存储的fileID转换为可访问的临时URL
 * @param {Array} fileIds - 文件ID数组
 * @returns {Object} fileID到临时URL的映射对象
 */
async function getTempUrlMap(fileIds = []) {
  if (
    !Array.isArray(fileIds) ||
    !fileIds.length ||
    !isCloudAvailable() ||
    !wx.cloud ||
    typeof wx.cloud.getTempFileURL !== 'function'
  ) {
    return {}
  }
  ensureDB()
  try {
    const res = await wx.cloud.getTempFileURL({
      fileList: Array.from(new Set(fileIds))
    })
    const map = {}
    ;(res.fileList || []).forEach(item => {
      if (item.fileID && item.tempFileURL) {
        map[item.fileID] = item.tempFileURL
      }
    })
    return map
  } catch (err) {
    console.error('获取临时图片地址失败:', err)
    return {}
  }
}

async function normalizeSpotSnapshots(spots = []) {
  if (!Array.isArray(spots) || !spots.length) return spots
  const fileIds = []
  spots.forEach(spot => {
    if (!spot || typeof spot !== 'object') return
    const fileId =
      spot.snapshotFileID ||
      (typeof spot.snapshot === 'string' && spot.snapshot.startsWith('cloud://') ? spot.snapshot : '')
    if (fileId) {
      fileIds.push(fileId)
    }
  })
  if (!fileIds.length) return spots
  const map = await getTempUrlMap(fileIds)
  spots.forEach(spot => {
    if (!spot || typeof spot !== 'object') return
    const fileId =
      spot.snapshotFileID ||
      (typeof spot.snapshot === 'string' && spot.snapshot.startsWith('cloud://') ? spot.snapshot : '')
    if (fileId && map[fileId]) {
      spot.snapshotFileID = fileId
      spot.snapshot = map[fileId]
    }
  })
  return spots
}

async function normalizeCommentImages(comments = []) {
  if (!Array.isArray(comments) || !comments.length) return comments
  const fileIds = []
  comments.forEach(comment => {
    if (!comment || typeof comment !== 'object') return
    let candidateIds = []
    if (Array.isArray(comment.imageFileIDs) && comment.imageFileIDs.length) {
      candidateIds = comment.imageFileIDs.slice()
    } else if (Array.isArray(comment.images) && comment.images.length) {
      candidateIds = comment.images.filter(img => typeof img === 'string' && img.startsWith('cloud://'))
      if (candidateIds.length) {
        comment.imageFileIDs = comment.images.slice()
      }
    }
    if (candidateIds.length) {
      candidateIds.forEach(id => fileIds.push(id))
    }
  })
  if (!fileIds.length) return comments
  const map = await getTempUrlMap(fileIds)
  comments.forEach(comment => {
    if (!comment || typeof comment !== 'object') return
    if (Array.isArray(comment.imageFileIDs) && comment.imageFileIDs.length) {
      comment.images = comment.imageFileIDs.map(id => map[id] || id)
    } else if (Array.isArray(comment.images) && comment.images.length) {
      comment.images = comment.images.map(img => (typeof img === 'string' && map[img] ? map[img] : img))
    }
  })
  return comments
}

/**
 * 数据库集合名称常量
 * 定义云数据库中各个集合的名称
 */
const COLLECTIONS = {
  SPOTS: 'scenic_spots',        // 景点集合
  USERS: 'users',               // 用户集合
  COMMENTS: 'comments',         // 景点评论集合
  FAVORITES: 'favorites',       // 收藏集合
  MARKERS: 'markers',           // 标记集合
  CHECK_INS: 'check_ins',       // 打卡记录集合
  POSTS: 'posts',               // 社区帖子集合
  POST_COMMENTS: 'post_comments' // 旅人圈帖子评论集合
}

/**
 * 获取当前用户ID（openid）
 */
function getCurrentUserId() {
  ensureDB()
  return new Promise((resolve, reject) => {
    if (!isCloudAvailable()) {
      reject(new Error('云开发不可用'))
      return
    }
    wx.cloud.callFunction({
      name: 'getOpenId',
      success: res => {
        resolve(res.result.openid)
      },
      fail: err => {
        console.error('获取用户ID失败:', err)
        reject(err)
      }
    })
  })
}

/**
 * 景点相关操作
 */
const spotsDB = {
  // 获取所有景点
  async getAll() {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return []
    }
    try {
      const res = await db.collection(COLLECTIONS.SPOTS).get()
      const spots = res.data || []
      await normalizeSpotSnapshots(spots)
      return spots
    } catch (err) {
      console.error('获取景点列表失败:', err)
      return []
    }
  },

  // 根据ID获取景点
  async getById(id) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return null
    }
    try {
      const res = await db.collection(COLLECTIONS.SPOTS).doc(id).get()
      if (res && res.data) {
        await normalizeSpotSnapshots([res.data])
      }
      return res.data
    } catch (err) {
      console.error('获取景点详情失败:', err)
      return null
    }
  },

  // 添加景点
  async add(spot) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      const openid = await getCurrentUserId()
      const res = await db.collection(COLLECTIONS.SPOTS).add({
        data: {
          ...spot,
          createdAt: db.serverDate(),
          updatedAt: db.serverDate(),
          _openid: openid
        }
      })
      return res._id
    } catch (err) {
      console.error('添加景点失败:', err)
      throw err
    }
  },

  // 更新景点
  async update(id, data) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      await db.collection(COLLECTIONS.SPOTS).doc(id).update({
        data: {
          ...data,
          updatedAt: db.serverDate()
        }
      })
      return true
    } catch (err) {
      console.error('更新景点失败:', err)
      throw err
    }
  },

  // 删除景点
  async delete(id) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      await db.collection(COLLECTIONS.SPOTS).doc(id).remove()
      return true
    } catch (err) {
      console.error('删除景点失败:', err)
      throw err
    }
  }
}

/**
 * 用户相关操作
 */
const usersDB = {
  // 根据手机号查找用户
  async findByPhone(phone) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return null
    }
    try {
      const res = await db.collection(COLLECTIONS.USERS)
        .where({ phone }).get()
      return res.data.length > 0 ? res.data[0] : null
    } catch (err) {
      console.error('查找用户失败:', err)
      return null
    }
  },

  // 创建用户
  async create(userData) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      const openid = await getCurrentUserId()
      const res = await db.collection(COLLECTIONS.USERS).add({
        data: {
          ...userData,
          openid,
          createdAt: db.serverDate(),
          updatedAt: db.serverDate()
        }
      })
      return res._id
    } catch (err) {
      console.error('创建用户失败:', err)
      throw err
    }
  },

  // 更新用户信息
  async update(phone, data) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      await db.collection(COLLECTIONS.USERS)
        .where({ phone })
        .update({
          data: {
            ...data,
            updatedAt: db.serverDate()
          }
        })
      return true
    } catch (err) {
      console.error('更新用户失败:', err)
      throw err
    }
  },

  // 获取用户信息
  async getByPhone(phone) {
    return await this.findByPhone(phone)
  }
}

/**
 * 收藏相关操作
 */
const favoritesDB = {
  // 获取用户收藏列表
  async getUserFavorites(phone) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return []
    }
    try {
      const res = await db.collection(COLLECTIONS.FAVORITES)
        .where({ userPhone: phone })
        .get()
      return res.data.map(item => item.spotId)
    } catch (err) {
      console.error('获取收藏列表失败:', err)
      return []
    }
  },

  // 添加收藏
  async add(phone, spotId) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      const openid = await getCurrentUserId()
      await db.collection(COLLECTIONS.FAVORITES).add({
        data: {
          userPhone: phone,
          spotId,
          _openid: openid,
          createdAt: db.serverDate()
        }
      })
      return true
    } catch (err) {
      console.error('添加收藏失败:', err)
      throw err
    }
  },

  // 取消收藏
  async remove(phone, spotId) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      await db.collection(COLLECTIONS.FAVORITES)
        .where({
          userPhone: phone,
          spotId
        })
        .remove()
      return true
    } catch (err) {
      console.error('取消收藏失败:', err)
      throw err
    }
  },

  // 检查是否收藏
  async isFavorited(phone, spotId) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return false
    }
    try {
      const res = await db.collection(COLLECTIONS.FAVORITES)
        .where({
          userPhone: phone,
          spotId
        })
        .count()
      return res.total > 0
    } catch (err) {
      console.error('检查收藏状态失败:', err)
      return false
    }
  }
}

/**
 * 评论相关操作
 */
const commentsDB = {
  // 获取景点评论
  async getBySpotId(spotId) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return []
    }
    try {
      const res = await db.collection(COLLECTIONS.COMMENTS)
        .where({ spotId })
        .orderBy('createdAt', 'desc')
        .get()
      // 为前端统一提供 id 字段，指向 _id，方便点赞等本地操作
      const comments = res.data.map(doc => ({
        ...doc,
        id: doc.id || doc._id
      }))
      await normalizeCommentImages(comments)
      return comments
    } catch (err) {
      console.error('获取评论失败:', err)
      return []
    }
  },

  // 添加评论
  async add(commentData) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      const openid = await getCurrentUserId()
      const res = await db.collection(COLLECTIONS.COMMENTS).add({
        data: {
          ...commentData,
          _openid: openid,
          createdAt: db.serverDate(),
          likes: 0,
          likedBy: [],
          replies: []
        }
      })
      return res._id
    } catch (err) {
      console.error('添加评论失败:', err)
      throw err
    }
  },

  // 更新评论（添加回复、点赞等）
  async update(id, data) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      await db.collection(COLLECTIONS.COMMENTS).doc(id).update({
        data: {
          ...data,
          updatedAt: db.serverDate()
        }
      })
      return true
    } catch (err) {
      console.error('更新评论失败:', err)
      throw err
    }
  },

  // 获取用户评论
  async getUserComments(phone) {
    if (!isCloudAvailable() || !db) {
      return []
    }
    try {
      const res = await db.collection(COLLECTIONS.COMMENTS)
        .where({ userPhone: phone })
        .orderBy('createdAt', 'desc')
        .get()
      return res.data
    } catch (err) {
      console.error('获取用户评论失败:', err)
      return []
    }
  },

  // 删除评论
  async delete(id) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      await db.collection(COLLECTIONS.COMMENTS).doc(id).remove()
      return true
    } catch (err) {
      console.error('删除评论失败:', err)
      throw err
    }
  }
}

/**
 * 帖子（社区动态）相关操作
 */
const postsDB = {
  // 获取所有帖子（按时间倒序）
  async getAll() {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return []
    }
    try {
      const res = await db
        .collection(COLLECTIONS.POSTS)
        .orderBy('createdAt', 'desc')
        .get()
      return res.data || []
    } catch (err) {
      console.error('获取帖子列表失败:', err)
      return []
    }
  },

  // 根据ID获取单条帖子
  async getById(id) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return null
    }
    try {
      const res = await db
        .collection(COLLECTIONS.POSTS)
        .doc(id)
        .get()
      return res.data || null
    } catch (err) {
      console.error('获取帖子详情失败:', err)
      return null
    }
  },

  // 根据话题标签获取帖子
  async getByTag(tag) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return []
    }
    try {
      const res = await db
        .collection(COLLECTIONS.POSTS)
        .where({
          tags: db.command.all([tag])
        })
        .orderBy('createdAt', 'desc')
        .get()
      return res.data || []
    } catch (err) {
      console.error('按话题获取帖子失败:', err)
      return []
    }
  },

  // 获取某个用户的帖子
  async getByUserPhone(userPhone) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return []
    }
    try {
      const res = await db
        .collection(COLLECTIONS.POSTS)
        .where({
          userPhone
        })
        .orderBy('createdAt', 'desc')
        .get()
      return res.data || []
    } catch (err) {
      console.error('获取用户帖子失败:', err)
      return []
    }
  },

  // 新增帖子
  async add(post) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      const openid = await getCurrentUserId()
      const res = await db.collection(COLLECTIONS.POSTS).add({
        data: {
          ...post,
          _openid: openid,
          createdAt: db.serverDate(),
          updatedAt: db.serverDate()
        }
      })
      return res._id
    } catch (err) {
      console.error('添加帖子失败:', err)
      throw err
    }
  },

  // 更新帖子（目前主要用于更新点赞数、评论数等）
  async update(id, data) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      await db.collection(COLLECTIONS.POSTS).doc(id).update({
        data: {
          ...data,
          updatedAt: db.serverDate()
        }
      })
      return true
    } catch (err) {
      console.error('更新帖子失败:', err)
      throw err
    }
  },

  // 删除帖子
  async delete(id) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      await db.collection(COLLECTIONS.POSTS).doc(id).remove()
      return true
    } catch (err) {
      console.error('删除帖子失败:', err)
      throw err
    }
  }
}

/**
 * 旅人圈帖子评论相关操作
 */
const postCommentsDB = {
  // 根据帖子ID获取评论（按时间倒序）
  async getByPostId(postId) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return []
    }
    try {
      const res = await db
        .collection(COLLECTIONS.POST_COMMENTS)
        .where({ postId })
        .orderBy('createdAt', 'desc')
        .get()
      return res.data || []
    } catch (err) {
      console.error('获取帖子评论失败:', err)
      return []
    }
  },

  // 添加评论
  async add(commentData) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      const openid = await getCurrentUserId()
      const res = await db.collection(COLLECTIONS.POST_COMMENTS).add({
        data: {
          ...commentData,
          _openid: openid,
          createdAt: db.serverDate(),
          updatedAt: db.serverDate()
        }
      })
      return res._id
    } catch (err) {
      console.error('添加帖子评论失败:', err)
      throw err
    }
  },

  // 删除评论
  async delete(id) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      await db.collection(COLLECTIONS.POST_COMMENTS).doc(id).remove()
      return true
    } catch (err) {
      console.error('删除帖子评论失败:', err)
      throw err
    }
  }
}

/**
 * 标记相关操作
 */
const markersDB = {
  // 获取用户标记
  async getUserMarkers(phone) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return []
    }
    try {
      const res = await db.collection(COLLECTIONS.MARKERS)
        .where({ userPhone: phone })
        .orderBy('createdAt', 'desc')
        .get()
      return res.data
    } catch (err) {
      console.error('获取用户标记失败:', err)
      return []
    }
  },

  // 获取所有标记（所有用户的）
  async getAllMarkers() {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return []
    }
    try {
      const res = await db.collection(COLLECTIONS.MARKERS)
        .orderBy('createdAt', 'desc')
        .get()
      return res.data
    } catch (err) {
      console.error('获取所有标记失败:', err)
      return []
    }
  },

  // 添加标记
  async add(markerData) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      const openid = await getCurrentUserId()
      const res = await db.collection(COLLECTIONS.MARKERS).add({
        data: {
          ...markerData,
          _openid: openid,
          createdAt: db.serverDate()
        }
      })
      return res._id
    } catch (err) {
      console.error('添加标记失败:', err)
      throw err
    }
  },

  // 删除标记
  async remove(phone, spotId) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return false
    }
    try {
      const res = await db.collection(COLLECTIONS.MARKERS)
        .where({
          userPhone: phone,
          spotId: spotId
        })
        .get()
      
      if (res.data.length === 0) {
        return false
      }
      
      const deletePromises = res.data.map(item => 
        db.collection(COLLECTIONS.MARKERS).doc(item._id).remove()
      )
      await Promise.all(deletePromises)
      return true
    } catch (err) {
      console.error('删除标记失败:', err)
      return false
    }
  }
}

/**
 * 打卡相关操作
 */
const checkInsDB = {
  // 获取用户打卡记录
  async getUserCheckIns(phone) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return []
    }
    try {
      const res = await db.collection(COLLECTIONS.CHECK_INS)
        .where({ userPhone: phone })
        .get()
      return res.data.map(item => item.spotId)
    } catch (err) {
      console.error('获取打卡记录失败:', err)
      return []
    }
  },

  // 添加打卡
  async add(phone, spotId) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      const openid = await getCurrentUserId()
      // 检查是否已打卡
      const existing = await db.collection(COLLECTIONS.CHECK_INS)
        .where({ userPhone: phone, spotId })
        .count()
      
      if (existing.total > 0) {
        return false // 已打卡
      }

      await db.collection(COLLECTIONS.CHECK_INS).add({
        data: {
          userPhone: phone,
          spotId,
          _openid: openid,
          createdAt: db.serverDate()
        }
      })
      return true
    } catch (err) {
      console.error('添加打卡失败:', err)
      throw err
    }
  },

  // 检查是否已打卡
  async isCheckedIn(phone, spotId) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      return false
    }
    try {
      const res = await db.collection(COLLECTIONS.CHECK_INS)
        .where({ userPhone: phone, spotId })
        .count()
      return res.total > 0
    } catch (err) {
      console.error('检查打卡状态失败:', err)
      return false
    }
  },

  // 取消打卡
  async remove(phone, spotId) {
    ensureDB()
    if (!isCloudAvailable() || !db) {
      throw new Error('云数据库不可用')
    }
    try {
      const res = await db.collection(COLLECTIONS.CHECK_INS)
        .where({
          userPhone: phone,
          spotId: spotId
        })
        .get()
      
      if (res.data.length === 0) {
        return false
      }
      
      const deletePromises = res.data.map(item => 
        db.collection(COLLECTIONS.CHECK_INS).doc(item._id).remove()
      )
      await Promise.all(deletePromises)
      return true
    } catch (err) {
      console.error('取消打卡失败:', err)
      throw err
    }
  }
}

module.exports = {
  db,
  _,
  isCloudAvailable,
  getCurrentUserId,
  spots: spotsDB,
  users: usersDB,
  favorites: favoritesDB,
  comments: commentsDB,
  markers: markersDB,
  checkIns: checkInsDB,
  posts: postsDB,
  postComments: postCommentsDB
}

