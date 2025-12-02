/**
 * pages/comment/comment.js - 发布评论页面
 * 
 * 功能说明：
 * 1. 为景点发布评论
 * 2. 评分功能（1-5星）
 * 3. 上传评论图片
 * 4. 评论保存到云数据库和本地存储
 */
const app = getApp()
const dbUtils = require('../../utils/db')

Page({
  data: {
    spotId: '',
    content: '',
    rating: 0,
    stars: [false, false, false, false, false],
    images: []
  },
  onLoad(options) {
    this.setData({ 
      spotId: options.id,
      rating: 0,
      stars: [false, false, false, false, false],
      content: '',
      images: []
    })
    const spots = app.getScenicSpots()
    this.spot = spots.find(item => item.id === options.id) || null
  },
  handleInput(e) {
    this.setData({ content: e.detail.value })
  },
  setRating(e) {
    const rating = Number(e.currentTarget.dataset.rating) || 0
    // 生成星星状态数组：[true, true, true, false, false] 表示前3颗点亮
    const stars = [1, 2, 3, 4, 5].map(starNum => starNum <= rating)
    console.log('设置评分:', rating, 'stars数组:', stars)
    this.setData({ 
      rating: rating,
      stars: stars
    })
    // 强制触发视图更新
    setTimeout(() => {
      this.setData({
        stars: stars
      })
    }, 0)
  },
  chooseImage() {
    wx.chooseImage({
      count: 3,
      success: ({ tempFilePaths }) => {
        this.setData({ images: [...this.data.images, ...tempFilePaths].slice(0, 3) })
      }
    })
  },
  removeImage(e) {
    const { index } = e.currentTarget.dataset
    const images = [...this.data.images]
    images.splice(index, 1)
    this.setData({ images })
  },
  // 如果选择的是本地临时路径，把图片上传到云存储，返回可跨设备访问的 fileID
  async ensureCloudImages(paths) {
    if (!paths || !paths.length) return []
    if (!wx.cloud || typeof wx.cloud.uploadFile !== 'function') {
      return paths
    }
    const tasks = paths.map(async (p) => {
      if (!p || !p.startsWith('wxfile://')) return p
      try {
        const res = await wx.cloud.uploadFile({
          cloudPath: `comment-images/${Date.now()}-${Math.floor(Math.random() * 10000)}.jpg`,
          filePath: p
        })
        return res.fileID || p
      } catch (err) {
        console.error('上传评论图片到云存储失败，使用本地路径回退:', err)
        return p
      }
    })
    return Promise.all(tasks)
  },
  async submit() {
    if (!this.spot) {
      wx.showToast({ title: '景点不存在', icon: 'none' })
      return
    }
    if (!this.data.content.trim()) {
      wx.showToast({ title: '请输入内容', icon: 'none' })
      return
    }
    if (this.data.rating === 0) {
      wx.showToast({ title: '请选择评分', icon: 'none' })
      return
    }
    
    const userSession = wx.getStorageSync('userSession')
    if (!userSession || !userSession.loggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    
    wx.showLoading({ title: '提交中...' })
    
    try {
      const profile = wx.getStorageSync('userProfile') || {}
      // 优先把本地临时图片上传到云存储，保证其他用户也能看到
      const cloudImages = await this.ensureCloudImages(this.data.images)
      const commentData = {
        spotId: this.spot.id,
        spotName: this.spot.name,
        userPhone: userSession.phone,
        user: profile.nickName || '匿名旅人',
        avatar: profile.avatarUrl || 'https://picsum.photos/seed/avatar/80/80',
        content: this.data.content.trim(),
        rating: Number(this.data.rating) || 0,
        images: cloudImages
      }
      
      // 添加到云数据库
      const commentId = await dbUtils.comments.add(commentData)
      
      // 同时更新本地存储（带上 _id，方便后续点赞同步）
      const comment = {
        id: commentId || `comment-${Date.now()}`,
        _id: commentId,
        ...commentData,
        likes: 0,
        likedBy: [],
        replies: [],
        createdAt: new Date().toLocaleString()
      }
      
      const spots = app.getScenicSpots()
      const updated = spots.map(item => {
        if (item.id === this.spot.id) {
          const nextComments = [comment, ...(item.comments || [])]
          // 计算平均评分
          const averageRating = this.calculateAverageRating(nextComments)
          return { ...item, comments: nextComments, rating: averageRating }
        }
        return item
      })
      app.updateScenicSpots(updated)
      
      // 更新云数据库中的景点评分
      const updatedSpot = updated.find(item => item.id === this.spot.id)
      if (updatedSpot && updatedSpot._id) {
        try {
          if (dbUtils.isCloudAvailable()) {
            await dbUtils.spots.update(updatedSpot._id, { rating: updatedSpot.rating })
          }
        } catch (err) {
          console.error('更新景点评分失败:', err)
        }
      }

      const account = wx.getStorageSync('userAccount') || {}
      const comments = account.comments || []
      comments.unshift(comment)
      wx.setStorageSync('userAccount', { ...account, comments })

      wx.hideLoading()
      wx.showToast({ title: '评论成功' })
      setTimeout(() => {
        wx.navigateBack()
      }, 800)
    } catch (err) {
      console.error('提交评论失败:', err)
      wx.hideLoading()
      // 降级到本地存储（本地模式不依赖云端 _id 和 likedBy）
      const profile = wx.getStorageSync('userProfile') || {}
      const comment = {
        id: `comment-${Date.now()}`,
        spotId: this.spot.id,
        spotName: this.spot.name,
        user: profile.nickName || '匿名旅人',
        avatar: profile.avatarUrl || 'https://picsum.photos/seed/avatar/80/80',
        content: this.data.content.trim(),
        rating: this.data.rating,
        images: this.data.images,
        likes: 0,
        likedBy: [],
        replies: [],
        createdAt: new Date().toLocaleString()
      }
      const spots = app.getScenicSpots()
      const updated = spots.map(item => {
        if (item.id === this.spot.id) {
          const nextComments = [comment, ...(item.comments || [])]
          // 计算平均评分
          const averageRating = this.calculateAverageRating(nextComments)
          return { ...item, comments: nextComments, rating: averageRating }
        }
        return item
      })
      app.updateScenicSpots(updated)

      const account = wx.getStorageSync('userAccount') || {}
      const comments = account.comments || []
      comments.unshift(comment)
      wx.setStorageSync('userAccount', { ...account, comments })

      wx.showToast({ title: '评论成功' })
      setTimeout(() => {
        wx.navigateBack()
      }, 800)
    }
  },
  // 计算平均评分
  calculateAverageRating(comments) {
    if (!comments || comments.length === 0) return 0
    const ratings = comments
      .map(comment => comment.rating)
      .filter(rating => rating && rating > 0)
    if (ratings.length === 0) return 0
    const sum = ratings.reduce((acc, rating) => acc + rating, 0)
    const average = sum / ratings.length
    // 保留一位小数
    return Math.round(average * 10) / 10
  }
})

