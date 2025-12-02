/**
 * pages/my-posts/my-posts.js - 我的帖子页面
 * 
 * 功能说明：
 * 1. 显示用户发布的所有帖子列表
 * 2. 支持查看自己的帖子和他人的帖子
 * 3. 从云数据库和本地存储加载帖子数据
 * 4. 编辑和删除帖子功能
 * 5. 跳转到帖子详情页
 */
Page({
  data: {
    posts: [],
    loading: true,
    isOtherUser: false,
    otherUserPhone: '',
    otherUserName: ''
  },
  onLoad(options) {
    // 检查是否是查看他人的旅人圈
    if (options && options.userPhone) {
      this.setData({
        isOtherUser: true,
        otherUserPhone: options.userPhone
      })
      wx.setNavigationBarTitle({ title: 'TA的旅人圈' })
      this.loadOtherUserPosts(options.userPhone)
    } else {
      wx.setNavigationBarTitle({ title: '我的旅人圈' })
      this.loadMyPosts()
    }
  },
  onShow() {
    // 每次显示时刷新帖子列表
    if (this.data.isOtherUser) {
      this.loadOtherUserPosts(this.data.otherUserPhone)
    } else {
      this.loadMyPosts()
    }
  },
  // 加载我的帖子
  async loadMyPosts() {
    this.setData({ loading: true })
    try {
      const userSession = wx.getStorageSync('userSession')
      const profile = wx.getStorageSync('userProfile') || {}
      const currentUser = profile.nickName || ''
      
      let allPosts = []

      // 1. 优先从云数据库获取当前用户的帖子
      if (userSession && userSession.phone && typeof getApp === 'function') {
        const dbUtils = require('../../utils/db')
        if (dbUtils.isCloudAvailable()) {
          try {
            const cloudPosts = await dbUtils.posts.getByUserPhone(userSession.phone)
            if (Array.isArray(cloudPosts) && cloudPosts.length > 0) {
              allPosts = allPosts.concat(
                cloudPosts.map(p => ({
                  ...p,
                  id: p._id || p.id
                }))
              )
            }
          } catch (cloudErr) {
            console.error('从云数据库获取我的帖子失败，使用本地数据回退:', cloudErr)
          }
        }
      }

      // 2. 从本地存储获取所有话题的帖子
      const topicPosts = wx.getStorageSync('topicPosts') || {}
      
      // 收集所有帖子
      for (const topicName in topicPosts) {
        const posts = topicPosts[topicName] || []
        allPosts = allPosts.concat(posts)
      }
      
      // 3. 从用户账户的帖子中获取
      const account = wx.getStorageSync('userAccount') || {}
      const userPosts = account.posts || []
      allPosts = allPosts.concat(userPosts)
      
      // 4. 筛选出当前用户发布的帖子
      const myPosts = allPosts.filter(post => {
        // 根据作者名称或用户ID匹配
        if (userSession && userSession.loggedIn) {
          const userId = userSession.phone || profile.nickName || ''
          return post.author === currentUser || post.userId === userId || post.userPhone === userSession.phone
        }
        return post.author === currentUser
      })
      
      // 去重（根据帖子ID）
      const uniquePosts = []
      const seenIds = new Set()
      myPosts.forEach(post => {
        const pid = post && (post.id || post._id)
        if (post && pid && !seenIds.has(pid)) {
          seenIds.add(pid)
          uniquePosts.push({
            ...post,
            id: pid
          })
        }
      })
      
      // 获取所有帖子的本地评论数映射（兼容老数据）
      const postComments = wx.getStorageSync('postComments') || {}
      
      // 格式化帖子数据
      const formattedPosts = uniquePosts.map(post => {
        const pid = post.id || post._id
        // 获取该帖子的评论数：优先用云端 posts 文档里的 comments 字段
        const comments = pid ? (postComments[pid] || []) : []
        const localCommentsCount = comments.length
        const commentsCount =
          typeof post.comments === 'number'
            ? post.comments
            : (post.commentsCount || localCommentsCount || 0)
        
        return {
          ...post,
          id: pid,
          time: this.formatTime(post.createdAt || post.time),
          // 确保 images 数组存在
          images: post.images || (post.image ? [post.image] : []),
          // 确保 content 存在
          content: post.content || post.mood || '',
          // 确保评论数存在
          comments: commentsCount,
          commentsCount,
          // 我的旅人圈页面所有帖子都是自己的
          isMine: !this.data.isOtherUser,
          // 确保 userPhone 字段存在（兼容 userId 和旧数据）
          userPhone: post.userPhone || post.userId || ''
        }
      })
      
      // 按时间倒序排列
      formattedPosts.sort((a, b) => {
        const timeA = new Date(a.createdAt || a.time || 0).getTime()
        const timeB = new Date(b.createdAt || b.time || 0).getTime()
        return timeB - timeA
      })
      
      this.setData({ 
        posts: formattedPosts,
        loading: false
      })
    } catch (err) {
      console.error('加载我的帖子失败:', err)
      this.setData({ 
        posts: [],
        loading: false
      })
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
  // 打开帖子详情
  openPost(e) {
    const { id } = e.currentTarget.dataset
    if (id) {
      wx.navigateTo({ url: `/pages/post-detail/post-detail?id=${id}` })
    }
  },
  // 下拉刷新
  onPullDownRefresh() {
    this.loadMyPosts()
    setTimeout(() => {
      wx.stopPullDownRefresh()
    }, 500)
  },
  // 上拉加载更多（暂时不实现，因为数据量不大）
  onReachBottom() {
    // 可以在这里实现加载更多功能
  },
  // 加载他人的帖子
  async loadOtherUserPosts(userPhone) {
    this.setData({ loading: true })
    try {
      let allPosts = []

      // 1. 优先从云数据库按 userPhone 获取
      if (userPhone) {
        const dbUtils = require('../../utils/db')
        if (dbUtils.isCloudAvailable()) {
          try {
            const cloudPosts = await dbUtils.posts.getByUserPhone(userPhone)
            if (Array.isArray(cloudPosts) && cloudPosts.length > 0) {
              allPosts = allPosts.concat(
                cloudPosts.map(p => ({
                  ...p,
                  id: p._id || p.id
                }))
              )
            }
          } catch (cloudErr) {
            console.error('从云数据库获取他人帖子失败，使用本地数据回退:', cloudErr)
          }
        }
      }

      // 2. 从本地存储获取所有话题的帖子
      const topicPosts = wx.getStorageSync('topicPosts') || {}
      
      // 收集所有帖子
      for (const topicName in topicPosts) {
        const posts = topicPosts[topicName] || []
        allPosts = allPosts.concat(posts)
      }
      
      // 3. 从用户账户的帖子中获取
      const account = wx.getStorageSync('userAccount') || {}
      const userPosts = account.posts || []
      allPosts = allPosts.concat(userPosts)
      
      // 4. 筛选出该用户发布的帖子（根据 userPhone 或 author）
      const otherUserPosts = allPosts.filter(post => {
        return post.userPhone === userPhone || post.userId === userPhone
      })
      
      // 如果通过 userPhone 没找到，尝试从云数据库获取用户信息，然后通过昵称匹配
      if (otherUserPosts.length === 0) {
        // 这里可以添加从云数据库获取用户信息的逻辑
        // 暂时先通过 userPhone 匹配
      }
      
      // 去重（根据帖子ID）
      const uniquePosts = []
      const seenIds = new Set()
      otherUserPosts.forEach(post => {
        const pid = post && (post.id || post._id)
        if (post && pid && !seenIds.has(pid)) {
          seenIds.add(pid)
          uniquePosts.push({
            ...post,
            id: pid
          })
        }
      })
      
      // 获取所有帖子的本地评论数映射（兼容老数据）
      const postComments = wx.getStorageSync('postComments') || {}
      
      // 格式化帖子数据
      const formattedPosts = uniquePosts.map(post => {
        const pid = post.id || post._id
        // 获取该帖子的评论数：优先用云端 posts 文档里的 comments 字段
        const comments = pid ? (postComments[pid] || []) : []
        const localCommentsCount = comments.length
        const commentsCount =
          typeof post.comments === 'number'
            ? post.comments
            : (post.commentsCount || localCommentsCount || 0)
        
        return {
          ...post,
          id: pid,
          time: this.formatTime(post.createdAt || post.time),
          // 确保 images 数组存在
          images: post.images || (post.image ? [post.image] : []),
          // 确保 content 存在
          content: post.content || post.mood || '',
          // 确保评论数存在
          comments: commentsCount,
          commentsCount,
          // 查看他人帖子时，不显示删除按钮
          isMine: false,
          // 确保 userPhone 字段存在（兼容 userId 和旧数据）
          userPhone: post.userPhone || post.userId || ''
        }
      })
      
      // 按时间倒序排列
      formattedPosts.sort((a, b) => {
        const timeA = new Date(a.createdAt || a.time || 0).getTime()
        const timeB = new Date(b.createdAt || b.time || 0).getTime()
        return timeB - timeA
      })
      
      this.setData({ 
        posts: formattedPosts,
        loading: false
      })
    } catch (err) {
      console.error('加载他人帖子失败:', err)
      this.setData({ 
        posts: [],
        loading: false
      })
    }
  },
  // 删除帖子
  deletePost(e) {
    // 查看他人帖子时不允许删除
    if (this.data.isOtherUser) {
      return
    }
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

