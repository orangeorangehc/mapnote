/**
 * pages/post-detail/post-detail.js - 帖子详情页面
 * 
 * 功能说明：
 * 1. 显示帖子详细信息（内容、图片、作者、时间等）
 * 2. 点赞/取消点赞功能
 * 3. 查看和发布评论
 * 4. 删除帖子功能（仅限作者）
 * 5. 图片预览功能
 */
const dbUtils = require('../../utils/db')

Page({
  data: {
    post: null,
    postId: '',
    comments: [],
    commentInput: '',
    isLiked: false,
    scrollIntoView: '',
    replyingTo: '', // 正在回复的用户名
    replyingToId: '', // 正在回复的评论ID
    currentUserId: '', // 当前用户ID
    loading: true,
    error: null
  },
  onLoad(options) {
    const { id } = options || {}
    if (!id) {
      this.setData({ 
        loading: false, 
        error: '缺少帖子ID' 
      })
      wx.showToast({ title: '参数错误', icon: 'none' })
      setTimeout(() => {
        wx.navigateBack()
      }, 1500)
      return
    }
    
    // 获取当前用户ID
    const userSession = wx.getStorageSync('userSession') || {}
    const profile = wx.getStorageSync('userProfile') || {}
    const currentUserId = userSession.phone || profile.nickName || ''
    
    this.setData({ 
      postId: id,
      currentUserId: currentUserId,
      loading: true,
      error: null
    })
    this.loadPost()
    this.loadComments()
  },
  onShow() {
    // 刷新点赞状态和评论
    if (this.data.postId) {
      this.loadPost()
      this.loadComments()
    }
  },
  // 加载帖子详情
  async loadPost() {
    this.setData({ loading: true, error: null })
    try {
      let foundPost = null
      
      // 1. 优先从云数据库获取
      if (dbUtils.isCloudAvailable() && this.data.postId) {
        try {
          const cloudPost = await dbUtils.posts.getById(this.data.postId)
          if (cloudPost) {
            foundPost = {
              ...cloudPost,
              id: cloudPost._id || this.data.postId
            }
          }
        } catch (cloudErr) {
          console.error('从云数据库加载帖子失败，使用本地存储回退:', cloudErr)
        }
      }

      // 2. 如果云端没找到，再从所有话题的帖子中查找
      if (!foundPost) {
        const topicPosts = wx.getStorageSync('topicPosts') || {}
      // 遍历所有话题的帖子
      for (const topicKey in topicPosts) {
        const posts = topicPosts[topicKey] || []
          const p = posts.find(x => x.id === this.data.postId)
          if (p) {
            foundPost = p
            break
          }
        }
      }
      
      // 3. 如果还没找到，尝试从用户账户的帖子中查找
      if (!foundPost) {
        const account = wx.getStorageSync('userAccount') || {}
        const posts = account.posts || []
        foundPost = posts.find(p => p.id === this.data.postId)
      }
      
      if (!foundPost) {
        this.setData({ 
          loading: false, 
          error: '帖子不存在',
          post: null
        })
        wx.showToast({ title: '帖子不存在', icon: 'none' })
        setTimeout(() => {
          wx.navigateBack()
        }, 1500)
        return
      }
      
      // 处理图片：将云存储 fileID 转换为临时 URL
      let images = foundPost.images || (foundPost.image ? [foundPost.image] : [])
      // 确保 images 是数组且过滤掉空值
      if (!Array.isArray(images)) {
        images = images ? [images] : []
      }
      images = images.filter(img => img && typeof img === 'string' && img.trim())
      
      // 转换云存储 fileID 为临时 URL
      if (images.length > 0) {
        images = await this.convertImageUrls(images)
      }
      
      console.log('帖子图片数据:', images)
      
      const postId = foundPost.id || foundPost._id || this.data.postId
      
      // 格式化帖子数据
      const formattedPost = {
        ...foundPost,
        id: postId,
        time: this.formatTime(foundPost.createdAt || foundPost.time),
        images: images,
        content: foundPost.content || foundPost.mood || '',
        isLiked: this.checkLiked(postId),
        commentsCount: this.getCommentsCount(postId),
        // 确保 userPhone 字段存在（兼容 userId 和旧数据）
        userPhone: foundPost.userPhone || foundPost.userId || ''
      }
      
      this.setData({ 
        post: formattedPost,
        loading: false,
        error: null
      })
      wx.setNavigationBarTitle({ title: `${formattedPost.author}的帖子` })
    } catch (err) {
      console.error('加载帖子失败:', err)
      this.setData({ 
        loading: false, 
        error: '加载失败，请重试',
        post: null
      })
      wx.showToast({ title: '加载失败', icon: 'none' })
    }
  },
  // 转换图片 URL（将云存储 fileID 转换为临时 URL）
  async convertImageUrls(images) {
    if (!images || !Array.isArray(images) || images.length === 0) {
      return []
    }
    
    // 检查是否有云存储 fileID
    const hasCloudFile = images.some(img => 
      typeof img === 'string' && (img.startsWith('cloud://') || img.includes('cloud://'))
    )
    
    if (!hasCloudFile || !wx.cloud || typeof wx.cloud.getTempFileURL !== 'function') {
      return images
    }
    
    try {
      // 收集所有需要转换的 fileID
      const fileIds = images.filter(img => 
        typeof img === 'string' && (img.startsWith('cloud://') || img.includes('cloud://'))
      )
      
      if (fileIds.length === 0) {
        return images
      }
      
      // 获取临时 URL
      const urlRes = await wx.cloud.getTempFileURL({
        fileList: fileIds
      })
      
      // 创建 fileID 到临时 URL 的映射
      const urlMap = {}
      if (urlRes.fileList && Array.isArray(urlRes.fileList)) {
        urlRes.fileList.forEach(item => {
          if (item.fileID && item.tempFileURL) {
            urlMap[item.fileID] = item.tempFileURL
          }
        })
      }
      
      // 转换图片 URL
      return images.map(img => {
        if (typeof img === 'string' && (img.startsWith('cloud://') || img.includes('cloud://'))) {
          return urlMap[img] || img
        }
        return img
      })
    } catch (err) {
      console.error('转换图片 URL 失败:', err)
      return images
    }
  },
  // 加载评论（优先从云数据库获取）
  async loadComments() {
    try {
      const profile = wx.getStorageSync('userProfile') || {}
      const currentUser = profile.nickName || ''
      let comments = []

      if (dbUtils.isCloudAvailable()) {
        try {
          comments = await dbUtils.postComments.getByPostId(this.data.postId)
        } catch (cloudErr) {
          console.error('从云数据库获取帖子评论失败:', cloudErr)
        }
      }

      // 如果云端没有拿到，兼容老的本地存储（降级）
      if ((!comments || comments.length === 0)) {
        const localCommentsMap = wx.getStorageSync('postComments') || {}
        comments = localCommentsMap[this.data.postId] || []
      }
      
      // 格式化评论数据
      const formattedComments = (comments || []).map(comment => ({
        ...comment,
        id: comment._id || comment.id, // 统一 id 字段
        time: this.formatTime(comment.createdAt || comment.time),
        isMine:
          comment.author === currentUser ||
          comment.userId === this.data.currentUserId ||
          comment.userPhone === wx.getStorageSync('userSession')?.phone,
        // 确保 userPhone 字段存在（兼容 userId）
        userPhone: comment.userPhone || comment.userId || ''
      }))
      
      this.setData({ comments: formattedComments })
    } catch (err) {
      console.error('加载评论失败:', err)
    }
  },
  // 格式化时间
  formatTime(timeStr) {
    if (!timeStr) return '刚刚'
    try {
      const now = new Date()
      const postTime = new Date(timeStr)
      const diff = now - postTime
      const minutes = Math.floor(diff / 60000)
      const hours = Math.floor(diff / 3600000)
      const days = Math.floor(diff / 86400000)
      
      if (minutes < 1) return '刚刚'
      if (minutes < 60) return `${minutes}分钟前`
      if (hours < 24) return `${hours}小时前`
      if (days < 7) return `${days}天前`
      return postTime.toLocaleDateString()
    } catch (err) {
      return '刚刚'
    }
  },
  // 检查是否已点赞
  checkLiked(postId) {
    const likedPosts = wx.getStorageSync('likedPosts') || []
    return likedPosts.includes(postId)
  },
  // 获取评论数量（优先使用当前帖子的 comments 字段或页面状态）
  getCommentsCount(postId) {
    if (this.data.post && this.data.post.commentsCount != null) {
      return this.data.post.commentsCount
    }
    if (Array.isArray(this.data.comments)) {
      return this.data.comments.length
    }
    return 0
  },
  // 切换点赞
  toggleLike(e) {
    const { id } = e.currentTarget.dataset
    const isLiked = this.checkLiked(id)
    const likedPosts = wx.getStorageSync('likedPosts') || []
    
    let newLikedPosts
    let newLikes
    
    if (isLiked) {
      // 取消点赞
      newLikedPosts = likedPosts.filter(pid => pid !== id)
      newLikes = Math.max(0, (this.data.post.likes || 0) - 1)
    } else {
      // 点赞
      newLikedPosts = [...likedPosts, id]
      newLikes = (this.data.post.likes || 0) + 1
    }
    
    wx.setStorageSync('likedPosts', newLikedPosts)
    
    // 更新帖子点赞数（需要更新所有存储位置）
    this.updatePostLikes(id, newLikes)
    
    this.setData({
      'post.isLiked': !isLiked,
      'post.likes': newLikes
    })
  },
  // 更新帖子点赞数
  updatePostLikes(postId, newLikes) {
    // 更新 topicPosts 中的点赞数
    const topicPosts = wx.getStorageSync('topicPosts') || {}
    for (const topicKey in topicPosts) {
      const posts = topicPosts[topicKey] || []
      const postIndex = posts.findIndex(p => p.id === postId)
      if (postIndex !== -1) {
        posts[postIndex].likes = newLikes
        topicPosts[topicKey] = posts
        break
      }
    }
    wx.setStorageSync('topicPosts', topicPosts)
    
    // 更新用户账户中的帖子点赞数
    const account = wx.getStorageSync('userAccount') || {}
    const posts = account.posts || []
    const postIndex = posts.findIndex(p => p.id === postId)
    if (postIndex !== -1) {
      posts[postIndex].likes = newLikes
      account.posts = posts
      wx.setStorageSync('userAccount', account)
    }
  },
  // 预览图片
  previewImage(e) {
    const { index } = e.currentTarget.dataset
    const images = this.data.post.images || []
    if (images.length === 0) return
    
    const currentIndex = parseInt(index) || 0
    wx.previewImage({
      current: images[currentIndex] || images[0],
      urls: images
    })
  },
  // 图片加载错误处理
  onImageError(e) {
    console.error('图片加载失败:', e)
    const { index } = e.currentTarget.dataset
    // 可以在这里设置默认图片或隐藏该图片
  },
  // 聚焦评论输入框
  focusComment() {
    // 滚动到评论区域
    this.setData({
      scrollIntoView: 'comments-section'
    })
  },
  // 处理评论输入
  handleCommentInput(e) {
    this.setData({ commentInput: e.detail.value })
  },
  // 评论输入框聚焦
  onCommentFocus() {
    // 可以在这里添加一些逻辑
  },
  // 评论输入框失焦
  onCommentBlur() {
    // 可以在这里添加一些逻辑
  },
  // 回复评论
  replyComment(e) {
    const { id, author } = e.currentTarget.dataset
    this.setData({
      replyingTo: author,
      replyingToId: id
    })
    // 聚焦输入框
    setTimeout(() => {
      this.setData({
        scrollIntoView: 'comments-section'
      })
    }, 100)
  },
  // 取消回复
  cancelReply() {
    this.setData({
      replyingTo: '',
      replyingToId: ''
    })
  },
  // 删除评论
  deleteComment(e) {
    const { id } = e.currentTarget.dataset
    const comment = this.data.comments.find(c => c.id === id)
    if (!comment) return
    
    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条评论吗？',
      success: async (res) => {
        if (!res.confirm) return
          try {
          // 1. 云端删除评论
          if (dbUtils.isCloudAvailable() && id) {
            try {
              await dbUtils.postComments.delete(id)
            } catch (cloudErr) {
              console.error('云端删除评论失败:', cloudErr)
            }
          }

          // 2. 本地旧数据兼容删除
            const postComments = wx.getStorageSync('postComments') || {}
            if (postComments[this.data.postId]) {
            postComments[this.data.postId] = postComments[this.data.postId].filter(c => (c.id || c._id) !== id)
              wx.setStorageSync('postComments', postComments)
            }
            
          // 3. 更新前端状态
            const newComments = this.data.comments.filter(c => c.id !== id)
            const commentsCount = newComments.length

          // 4. 更新云端帖子评论数（如果可用）
          if (dbUtils.isCloudAvailable() && this.data.postId) {
            try {
              await dbUtils.posts.update(this.data.postId, {
                comments: commentsCount
              })
            } catch (cloudErr) {
              console.error('更新云端帖子评论数失败:', cloudErr)
            }
          }
            
            this.setData({
              comments: newComments,
            'post.commentsCount': commentsCount,
            'post.comments': commentsCount
            })
            
            wx.showToast({ title: '删除成功', icon: 'success' })
          } catch (err) {
            console.error('删除评论失败:', err)
            wx.showToast({ title: '删除失败', icon: 'none' })
        }
      }
    })
  },
  // 提交评论
  async submitComment() {
    const content = this.data.commentInput.trim()
    if (!content) {
      wx.showToast({ title: '请输入评论内容', icon: 'none' })
      return
    }
    
    const userSession = wx.getStorageSync('userSession')
    if (!userSession || !userSession.loggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    
    const profile = wx.getStorageSync('userProfile') || {}
    const now = new Date()
    
    // 1. 构造基础评论数据
    const baseComment = {
      postId: this.data.postId,
      author: profile.nickName || '匿名旅人',
      avatar: profile.avatarUrl || 'https://picsum.photos/seed/avatar/80/80',
      content: content,
      createdAt: now.toISOString(),
      time: '刚刚',
      userId: userSession.phone || profile.nickName || '',
      userPhone: userSession.phone || profile.nickName || '',
      replyTo: this.data.replyingTo || '',
      replyToId: this.data.replyingToId || ''
    }

    let finalCommentId = `comment-${now.getTime()}`
    let finalComment = { ...baseComment, id: finalCommentId }

    // 2. 优先写入云数据库
    if (dbUtils.isCloudAvailable()) {
      try {
        const cloudId = await dbUtils.postComments.add({
          ...baseComment,
          // createdAt 在云端会被 serverDate 覆盖，这里本地字段仅用于前端回显
        })
        if (cloudId) {
          finalCommentId = cloudId
          finalComment = {
            ...baseComment,
            id: cloudId,
            _id: cloudId
          }
        }
      } catch (cloudErr) {
        console.error('发表云端评论失败，使用本地存储回退:', cloudErr)
      }
    }
    
    // 3. 本地旧数据兼容存储
    const postComments = wx.getStorageSync('postComments') || {}
    if (!postComments[this.data.postId]) {
      postComments[this.data.postId] = []
    }
    postComments[this.data.postId].unshift(finalComment)
    wx.setStorageSync('postComments', postComments)
    
    // 4. 更新评论数（本地 & 云端）
    const commentsCount = postComments[this.data.postId].length

    if (dbUtils.isCloudAvailable() && this.data.postId) {
      try {
        await dbUtils.posts.update(this.data.postId, {
          comments: commentsCount
        })
      } catch (cloudErr) {
        console.error('更新云端帖子评论数失败:', cloudErr)
      }
    }
    
    // 5. 更新显示
    const currentUser = profile.nickName || ''
    const updatedComment = {
      ...finalComment,
      isMine:
        finalComment.author === currentUser ||
        finalComment.userId === this.data.currentUserId
    }
    
    this.setData({
      comments: [updatedComment, ...this.data.comments],
      commentInput: '',
      replyingTo: '',
      replyingToId: '',
      'post.commentsCount': commentsCount,
      'post.comments': commentsCount,
      scrollIntoView: 'comments-section'
    })
    
    wx.showToast({ title: this.data.replyingTo ? '回复成功' : '评论成功', icon: 'success' })
    
    // 延迟滚动到评论区域
    setTimeout(() => {
      this.setData({
        scrollIntoView: 'comments-section'
      })
    }, 100)
  },
  // 更新帖子评论数（仅本地缓存，云端在 add/delete 评论时单独更新）
  updatePostCommentsCount(postId, newCount) {
    // 更新 topicPosts 中的评论数
    const topicPosts = wx.getStorageSync('topicPosts') || {}
    for (const topicKey in topicPosts) {
      const posts = topicPosts[topicKey] || []
      const postIndex = posts.findIndex(p => p.id === postId)
      if (postIndex !== -1) {
        posts[postIndex].comments = newCount
        topicPosts[topicKey] = posts
        break
      }
    }
    wx.setStorageSync('topicPosts', topicPosts)
    
    // 更新用户账户中的帖子评论数
    const account = wx.getStorageSync('userAccount') || {}
    const posts = account.posts || []
    const postIndex = posts.findIndex(p => p.id === postId)
    if (postIndex !== -1) {
      posts[postIndex].comments = newCount
      account.posts = posts
      wx.setStorageSync('userAccount', account)
    }
  },
  // 跳转到话题页面
  openTopic(e) {
    const { tag } = e.currentTarget.dataset
    if (!tag) return
    
    const topicTitle = `#${tag}`
    const topicDesc = `分享关于${tag}的精彩内容`
    const topicHash = `#${tag}`
    
    const query = `?title=${encodeURIComponent(topicTitle)}&desc=${encodeURIComponent(topicDesc)}&hash=${encodeURIComponent(topicHash)}`
    wx.navigateTo({ url: `/pages/community/topic/topic${query}` })
  }
})

