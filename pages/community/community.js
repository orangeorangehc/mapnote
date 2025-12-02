/**
 * pages/community/community.js - 旅人圈页面（社区动态）
 * 
 * 功能说明：
 * 1. 显示社区帖子列表（随机展示）
 * 2. 显示话题列表（包括基础话题和已标记景点）
 * 3. 支持下拉刷新和上拉加载更多
 * 4. 支持点赞、评论、删除帖子
 * 5. 跳转到话题详情页和发布页面
 */
const app = getApp()
const dbUtils = require('../../utils/db')

// 基础话题列表（默认话题）
const baseTopics = ['夜爬计划', '国潮CityWalk', '亲子自然营', '夕阳', '徒步', '晨雾', '光影', '打卡']

const mockPosts = [
  {
    id: 'post-1',
    author: '海风与鹿',
    avatar: 'https://picsum.photos/seed/community1/80/80',
    time: '2小时前',
    spot: '云隐茶山',
    mood: '清晨雾气弥漫，茶香刚刚唤醒山谷。',
    tags: ['徒步', '晨雾'],
    images: [
      'https://picsum.photos/seed/community1a/400/260',
      'https://picsum.photos/seed/community1b/400/260'
    ],
    likes: 124,
    comments: 23
  },
  {
    id: 'post-2',
    author: '星野旅人',
    avatar: 'https://picsum.photos/seed/community2/80/80',
    time: '昨天',
    spot: '星幕美术馆',
    mood: '沉浸式光影展，仿佛漫步星河。',
    tags: ['光影', '打卡'],
    images: ['https://picsum.photos/seed/community2a/400/260'],
    likes: 98,
    comments: 14
  }
]

Page({
  data: {
    posts: [],
    topicPages: [], // 分页的话题列表，每页3个
    highlight: {
      title: '今日主题 · 夕阳',
      desc: '分享你见过最美的夕阳色卡',
      hash: '#Sunset'
    }
  },
  async onLoad() {
    this.setData({
      posts: [],
      topicPages: [] // 初始化为空数组
    })
    // 加载已有话题作为讨论区主题
    await this.loadTopicsFromExisting()
    // 随机加载帖子
    await this.loadRandomPosts()
  },
  // 从所有话题的帖子中随机加载
  async loadRandomPosts() {
    try {
      let allPosts = []

      // 1. 优先从云数据库获取所有帖子
      if (dbUtils.isCloudAvailable()) {
        const cloudPosts = await dbUtils.posts.getAll()
        if (Array.isArray(cloudPosts) && cloudPosts.length > 0) {
          allPosts = allPosts.concat(
            cloudPosts.map(p => ({
              ...p,
              // 云数据库的 _id 作为主键
              id: p._id || p.id
            }))
          )
        }
      }

      // 2. 从本地存储获取所有话题的帖子（兼容旧数据）
      const topicPosts = wx.getStorageSync('topicPosts') || {}
      for (const topicName in topicPosts) {
        const posts = topicPosts[topicName] || []
        allPosts = allPosts.concat(posts)
      }
      
      // 3. 从用户账户的帖子中获取（可能有没有标签的帖子）
      const account = wx.getStorageSync('userAccount') || {}
      const userPosts = account.posts || []
      allPosts = allPosts.concat(userPosts)
      
      // 4. 去重（根据帖子ID）
      const uniquePosts = []
      const seenIds = new Set()
      allPosts.forEach(post => {
        const pid = post && (post.id || post._id)
        if (post && pid && !seenIds.has(pid)) {
          seenIds.add(pid)
          uniquePosts.push({
            ...post,
            id: pid
          })
        }
      })
      allPosts = uniquePosts
      
      // 5. 如果没有帖子，使用示例数据
      if (allPosts.length === 0) {
        allPosts = mockPosts
      }
      
      // 6. 获取所有帖子的本地评论映射（仅用于兼容老数据）
      const postComments = wx.getStorageSync('postComments') || {}
      
      // 7. 获取当前用户信息
      const userSession = wx.getStorageSync('userSession') || {}
      const profile = wx.getStorageSync('userProfile') || {}
      const currentUser = profile.nickName || ''
      const currentUserId = userSession.phone || profile.nickName || ''
      
      // 8. 格式化帖子数据（确保时间格式正确）
      const formattedPosts = allPosts.map(post => {
        const pid = post.id || post._id
        // 获取该帖子的评论数：优先用云端 posts 文档里的 comments 字段，兼容老数据用本地评论列表长度
        const comments = pid ? (postComments[pid] || []) : []
        const localCommentsCount = comments.length
        const commentsCount =
          typeof post.comments === 'number'
            ? post.comments
            : (post.commentsCount || localCommentsCount || 0)
        
        // 判断是否是当前用户的帖子
        const isMine =
          post.author === currentUser ||
          post.userId === currentUserId ||
          post.userPhone === (userSession.phone || '')
        
        return {
          ...post,
          id: pid,
          time: this.formatTime(post.createdAt || post.time),
          // 确保 images 数组存在
          images: post.images || (post.image ? [post.image] : []),
          // 确保评论数存在
          comments: commentsCount,
          commentsCount,
          // 标记是否是当前用户的帖子
          isMine: isMine,
          // 确保 userPhone 字段存在（兼容 userId 和旧数据）
          userPhone: post.userPhone || post.userId || ''
        }
      })
      
      // 9. 随机打乱并选择帖子（每次显示10-15个）
      const shuffled = this.shuffleArray([...formattedPosts])
      const randomPosts = shuffled.slice(0, Math.min(12, shuffled.length))
      
      this.setData({ posts: randomPosts })
    } catch (err) {
      console.error('加载随机帖子失败:', err)
      // 降级：使用示例数据
      this.setData({ posts: mockPosts })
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
  async loadTopicsFromExisting() {
    try {
      // 获取所有已有话题（包括基础话题和已标记的景点）
      let allTopics = [...baseTopics]
      
      // 获取所有用户的标记
      let markers = []
      // 从云数据库获取所有标记
      if (dbUtils.isCloudAvailable()) {
        markers = await dbUtils.markers.getAllMarkers()
      }
      
      // 如果云数据库没有或为空，尝试从本地存储获取（降级方案）
      if (!markers || markers.length === 0) {
        // 尝试从所有本地账户中收集标记
        // 注意：本地存储只能获取当前用户的标记
        const account = wx.getStorageSync('userAccount') || {}
        markers = account.markers || []
      }
      
      if (markers.length > 0) {
        // 获取所有景点
        const allSpots = app.getScenicSpots()
        
        // 获取已标记景点的名称（去重）
        const markedSpotNames = markers
          .map(marker => {
            const spot = allSpots.find(s => s.id === marker.spotId)
            return spot ? spot.name : null
          })
          .filter(name => name !== null)
        
        // 合并到话题列表（去重）
        allTopics = [...new Set([...allTopics, ...markedSpotNames])]
      }
      
      // 确保至少有一些话题
      if (allTopics.length === 0) {
        allTopics = baseTopics
      }
      
      // 转换为讨论区主题格式
      const allTopicItems = allTopics.map((topic, index) => ({
        id: `topic-${index + 1}`,
        title: topic,
        desc: `分享关于${topic}的精彩内容`,
        joined: Math.floor(Math.random() * 200) + 50 // 随机参与人数
      }))
      
      // 随机选择话题并分组（每页3个）
      const shuffled = this.shuffleArray([...allTopicItems])
      const topicPages = []
      for (let i = 0; i < shuffled.length; i += 3) {
        const page = shuffled.slice(i, i + 3)
        if (page.length > 0) {
          topicPages.push(page)
        }
      }
      
      // 如果没有任何话题，至少显示基础话题的一页
      if (topicPages.length === 0 && allTopicItems.length > 0) {
        topicPages.push(allTopicItems.slice(0, 3))
      }
      
      console.log('话题分页数据:', topicPages, '总数:', allTopicItems.length)
      this.setData({ topicPages })
    } catch (err) {
      console.error('加载话题失败:', err)
      // 降级：使用基础话题
      const allTopicItems = baseTopics.map((topic, index) => ({
        id: `topic-${index + 1}`,
        title: topic,
        desc: `分享关于${topic}的精彩内容`,
        joined: Math.floor(Math.random() * 200) + 50
      }))
      
      const shuffled = this.shuffleArray([...allTopicItems])
      const topicPages = []
      for (let i = 0; i < shuffled.length; i += 3) {
        topicPages.push(shuffled.slice(i, i + 3))
      }
      
      if (topicPages.length === 0) {
        topicPages.push([])
      }
      
      console.log('降级话题分页数据:', topicPages)
      this.setData({ topicPages })
    }
  },
  // 随机打乱数组
  shuffleArray(array) {
    const shuffled = [...array]
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }
    return shuffled
  },
  async onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().updateSelected(1)
    }
    // 刷新话题列表，确保显示最新的已标记景点
    await this.loadTopicsFromExisting()
    // 刷新帖子列表
    await this.loadRandomPosts()
  },
  // 下拉刷新
  onPullDownRefresh() {
    this.loadRandomPosts().then(() => {
      wx.stopPullDownRefresh()
    }).catch(() => {
      wx.stopPullDownRefresh()
    })
  },
  // 上拉加载更多（随机刷新）
  onReachBottom() {
    wx.showLoading({ title: '刷新中...' })
    this.loadRandomPosts().then(() => {
      wx.hideLoading()
      wx.showToast({ title: '刷新成功', icon: 'success', duration: 1000 })
    }).catch(() => {
      wx.hideLoading()
    })
  },
  openPost(e) {
    const { id } = e.currentTarget.dataset
    wx.navigateTo({ url: `/pages/post-detail/post-detail?id=${id}` })
  },
  likePost(e) {
    const { id } = e.currentTarget.dataset
    const posts = this.data.posts.map(item => {
      if (item.id === id) {
        return { ...item, likes: item.likes + 1 }
      }
      return item
    })
    this.setData({ posts })
  },
  openHighlight(e) {
    this.navigateTopic({
      title: this.data.highlight.title,
      desc: this.data.highlight.desc,
      hash: this.data.highlight.hash
    })
  },
  openTopic(e) {
    const { id } = e.currentTarget.dataset
    // 从所有分页中查找话题
    let target = null
    for (const page of this.data.topicPages) {
      target = page.find(item => item.id === id)
      if (target) break
    }
    if (!target) return
    this.navigateTopic({
      title: `#${target.title}`,
      desc: target.desc,
      hash: `#${target.title}`
    })
  },
  navigateTopic(topic) {
    const query = `?title=${encodeURIComponent(topic.title)}&desc=${encodeURIComponent(topic.desc)}&hash=${encodeURIComponent(topic.hash)}`
    wx.navigateTo({ url: `/pages/community/topic/topic${query}` })
  },
  handleAddClick() {
    wx.navigateTo({ url: '/pages/publish/publish' })
  },
  // 删除帖子
  deletePost(e) {
    const { id } = e.currentTarget.dataset
    if (!id) return
    
    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条帖子吗？删除后不可恢复。',
      confirmText: '删除',
      confirmColor: '#ff4757',
      success: (res) => {
        if (res.confirm) {
          try {
            // 从 topicPosts 中删除
            const topicPosts = wx.getStorageSync('topicPosts') || {}
            for (const topicName in topicPosts) {
              topicPosts[topicName] = topicPosts[topicName].filter(post => post.id !== id)
            }
            wx.setStorageSync('topicPosts', topicPosts)
            
            // 从 userAccount.posts 中删除
            const account = wx.getStorageSync('userAccount') || {}
            if (account.posts) {
              account.posts = account.posts.filter(post => post.id !== id)
              wx.setStorageSync('userAccount', account)
            }
            
            // 删除该帖子的评论
            const postComments = wx.getStorageSync('postComments') || {}
            if (postComments[id]) {
              delete postComments[id]
              wx.setStorageSync('postComments', postComments)
            }
            
            // 更新显示
            const posts = this.data.posts.filter(post => post.id !== id)
            this.setData({ posts })
            
            wx.showToast({ title: '删除成功', icon: 'success' })
          } catch (err) {
            console.error('删除帖子失败:', err)
            wx.showToast({ title: '删除失败', icon: 'none' })
          }
        }
      }
    })
  }
})

