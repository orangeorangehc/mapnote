/**
 * pages/detail/detail.js - 景点详情页面
 * 
 * 功能说明：
 * 1. 显示景点详细信息（名称、地址、图片、评分等）
 * 2. 收藏/取消收藏景点
 * 3. 打卡/取消打卡功能
 * 4. 查看和发布评论
 * 5. 评论点赞和回复功能
 * 6. 图片轮播查看
 * 7. 跳转到话题页面
 */
const app = getApp()
const dbUtils = require('../../utils/db')

Page({
  data: {
    spot: null,
    isFavorite: false,
    isCheckedIn: false,
    focusedCommentId: '',
    replyVisible: false,
    replyTarget: null,
    replyContent: '',
    canDelete: false,
    currentImageIndex: 0,
    swiperImages: [],
    loading: true,
    error: null
  },
  onLoad(options) {
    if (!options.id) {
      this.setData({ loading: false, error: '缺少景点ID' })
      wx.showToast({ title: '参数错误', icon: 'none' })
      return
    }
    this.spotId = options.id
    this.focusedCommentId = options.commentId || ''
    this.loadSpot()
  },
  onShow() {
    if (this.spotId) {
      this.loadSpot()
    }
  },
  async loadSpot() {
    this.setData({ loading: true, error: null })
    try {
      // 优先从云数据库加载
      let spot = await dbUtils.spots.getById(this.spotId)
      if (!spot) {
        // 降级到本地存储
        const spots = app.getScenicSpots()
        spot = spots.find(item => item.id === this.spotId) || null
      }
      
      if (!spot) {
        this.setData({ loading: false, error: '未找到景点' })
        wx.showToast({ title: '未找到景点', icon: 'none' })
        return
      }
      
      // 从云数据库加载评论
      const comments = await dbUtils.comments.getBySpotId(this.spotId)
      
      const userSession = wx.getStorageSync('userSession')
      let isFavorite = false
      let isCheckedIn = false
      let canDelete = false
      
      if (userSession && userSession.loggedIn) {
        // 从云数据库检查收藏和打卡状态
        isFavorite = await dbUtils.favorites.isFavorited(userSession.phone, this.spotId)
        isCheckedIn = await dbUtils.checkIns.isCheckedIn(userSession.phone, this.spotId)
        
        // 检查是否可以删除（用户标记的景点）
        const userMarkers = await dbUtils.markers.getUserMarkers(userSession.phone)
        canDelete = userMarkers.some(item => item.spotId === this.spotId)
      } else {
        // 降级到本地存储
        const account = wx.getStorageSync('userAccount') || {}
        const favorites = account.favorites || []
        const checkIns = account.checkIns || []
        const markers = account.markers || []
        isFavorite = favorites.includes(this.spotId)
        isCheckedIn = checkIns.includes(this.spotId)
        canDelete = markers.some(item => item.spotId === this.spotId)
      }
      
      // 处理照片数组：优先使用snapshots，如果没有则使用snapshot
      const swiperImages = spot.snapshots && spot.snapshots.length > 0 
        ? spot.snapshots 
        : (spot.snapshot ? [spot.snapshot] : [])
      
      // 计算平均评分
      const allComments = comments.length > 0 ? comments : (spot.comments || [])
      // 确保评论中的 rating 是数字类型，并生成星星状态数组
      const currentUserPhone = userSession && userSession.loggedIn ? userSession.phone : null
      const normalizedComments = allComments.map(comment => {
        // 确保 rating 是数字，并取整
        let rating = comment.rating
        if (typeof rating === 'string') {
          rating = parseFloat(rating)
        }
        rating = Number(rating) || 0
        const validRating = (rating > 0 && rating <= 5) ? Math.floor(rating) : 0
        // 生成星星状态数组：[true, true, true, false, false] 表示前3颗点亮
        const stars = [1, 2, 3, 4, 5].map(starNum => starNum <= validRating)
        // 判断是否是当前用户的评论
        const isMyComment = currentUserPhone && (comment.userPhone === currentUserPhone)
        // 确保有 id 字段
        const id = comment._id || comment.id
        console.log('详情页评论评分处理:', {
          user: comment.user,
          originalRating: comment.rating,
          validRating: validRating,
          stars: stars,
          isMyComment: isMyComment,
          userPhone: comment.userPhone
        })
        return {
          ...comment,
          id: id,
          rating: validRating,
          stars: stars,
          isMyComment: isMyComment || false,
          // 确保保留 userPhone 字段，如果不存在则尝试从其他字段获取
          userPhone: comment.userPhone || comment.userId || ''
        }
      })
      const averageRating = this.calculateAverageRating(normalizedComments)
      
      // 更新景点评分
      const updatedSpot = {
        ...spot,
        comments: normalizedComments,
        keywords: spot.keywords || [],
        rating: averageRating
      }
      
      // 如果评分有变化，更新到存储
      if (averageRating !== spot.rating) {
        this.updateSpotRating(updatedSpot)
      }
      
      this.setData({
        spot: updatedSpot,
        isFavorite,
        isCheckedIn,
        canDelete,
        swiperImages,
        currentImageIndex: 0,
        loading: false,
        error: null
      })
    } catch (err) {
      console.error('加载景点失败:', err)
      // 降级到本地存储
      const spots = app.getScenicSpots()
      const spot = spots.find(item => item.id === this.spotId) || null
      if (!spot) {
        this.setData({ loading: false, error: '加载失败，请重试' })
        wx.showToast({ title: '未找到景点', icon: 'none' })
        return
      }
      const account = wx.getStorageSync('userAccount') || {}
      const favorites = account.favorites || []
      const checkIns = account.checkIns || []
      const markers = account.markers || []
      // 处理照片数组：优先使用snapshots，如果没有则使用snapshot
      const swiperImages = spot.snapshots && spot.snapshots.length > 0 
        ? spot.snapshots 
        : (spot.snapshot ? [spot.snapshot] : [])
      
      // 计算平均评分
      const allComments = spot.comments || []
      // 确保评论中的 rating 是数字类型，并生成星星状态数组
      const userSession = wx.getStorageSync('userSession')
      const currentUserPhone = userSession && userSession.loggedIn ? userSession.phone : null
      const normalizedComments = allComments.map(comment => {
        const rating = Number(comment.rating) || 0
        const validRating = (rating > 0 && rating <= 5) ? rating : 0
        // 生成星星状态数组：[true, true, true, false, false] 表示前3颗点亮
        const stars = [1, 2, 3, 4, 5].map(starNum => starNum <= validRating)
        // 判断是否是当前用户的评论
        
        const isMyComment = currentUserPhone && comment.userPhone && (comment.userPhone === currentUserPhone)
        // 确保有 id 字段
        const id = comment._id || comment.id
        return {
          ...comment,
          id: id,
          rating: validRating,
          stars: stars,
          isMyComment: isMyComment || false,
          // 确保保留 userPhone 字段
          userPhone: comment.userPhone || ''
        }
      })
      const averageRating = this.calculateAverageRating(normalizedComments)
      
      // 更新景点评分
      const updatedSpot = {
        ...spot,
        comments: normalizedComments,
        keywords: spot.keywords || [],
        rating: averageRating
      }
      
      // 如果评分有变化，更新到存储
      if (averageRating !== spot.rating) {
        this.updateSpotRating(updatedSpot)
      }
      
      this.setData({
        spot: updatedSpot,
        isFavorite: favorites.includes(spot.id),
        isCheckedIn: checkIns.includes(spot.id),
        canDelete: markers.some(item => item.spotId === spot.id),
        swiperImages,
        currentImageIndex: 0,
        loading: false,
        error: null
      })
    }
  },
  async toggleFavorite() {
    const userSession = wx.getStorageSync('userSession')
    if (!userSession || !userSession.loggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    
    try {
      const isFavorited = await dbUtils.favorites.isFavorited(userSession.phone, this.spotId)
      if (isFavorited) {
        await dbUtils.favorites.remove(userSession.phone, this.spotId)
        wx.showToast({ title: '已取消收藏', icon: 'none' })
        this.setData({ isFavorite: false })
      } else {
        await dbUtils.favorites.add(userSession.phone, this.spotId)
        wx.showToast({ title: '收藏成功', icon: 'success' })
        this.setData({ isFavorite: true })
      }
      
      // 同时更新本地存储
      const account = wx.getStorageSync('userAccount') || {}
      const favorites = new Set(account.favorites || [])
      if (isFavorited) {
        favorites.delete(this.spotId)
      } else {
        favorites.add(this.spotId)
      }
      wx.setStorageSync('userAccount', { ...account, favorites: Array.from(favorites) })
    } catch (err) {
      console.error('收藏操作失败:', err)
      // 降级到本地存储
      const account = wx.getStorageSync('userAccount') || {}
      const favorites = new Set(account.favorites || [])
      if (favorites.has(this.spotId)) {
        favorites.delete(this.spotId)
        wx.showToast({ title: '已取消收藏', icon: 'none' })
      } else {
        favorites.add(this.spotId)
        wx.showToast({ title: '收藏成功', icon: 'success' })
      }
      const updated = { ...account, favorites: Array.from(favorites) }
      wx.setStorageSync('userAccount', updated)
      this.setData({ isFavorite: favorites.has(this.spotId) })
    }
  },
  goComment() {
    wx.navigateTo({ url: `/pages/comment/comment?id=${this.spotId}` })
  },
  goEdit() {
    if (!this.data.canDelete) return
    wx.navigateTo({ url: `/pages/edit/edit?id=${this.spotId}` })
  },
  async goCheckIn() {
    const userSession = wx.getStorageSync('userSession')
    if (!userSession || !userSession.loggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    
    // 如果已经打卡，则取消打卡
    if (this.data.isCheckedIn) {
      try {
        await dbUtils.checkIns.remove(userSession.phone, this.spotId)
        
        // 更新本地状态
        this.setData({ isCheckedIn: false })
        
        // 同时更新本地存储
        const account = wx.getStorageSync('userAccount') || {}
        const checkIns = (account.checkIns || []).filter(id => id !== this.spotId)
        wx.setStorageSync('userAccount', { ...account, checkIns })
        
        wx.showToast({ title: '已取消打卡', icon: 'success' })
      } catch (err) {
        console.error('取消打卡失败:', err)
        // 降级到本地存储
        const account = wx.getStorageSync('userAccount') || {}
        const checkIns = (account.checkIns || []).filter(id => id !== this.spotId)
        wx.setStorageSync('userAccount', { ...account, checkIns })
        this.setData({ isCheckedIn: false })
        wx.showToast({ title: '已取消打卡', icon: 'success' })
      }
      return
    }
    
    // 未打卡，执行打卡操作
    try {
      const success = await dbUtils.checkIns.add(userSession.phone, this.spotId)
      if (success) {
        this.setData({ isCheckedIn: true })
        wx.showToast({ title: '打卡成功', icon: 'success' })
        
        // 同时更新本地存储
        const account = wx.getStorageSync('userAccount') || {}
        const checkIns = new Set(account.checkIns || [])
        checkIns.add(this.spotId)
        wx.setStorageSync('userAccount', { ...account, checkIns: Array.from(checkIns) })
      } else {
        wx.showToast({ title: '已打卡', icon: 'none' })
        this.setData({ isCheckedIn: true })
      }
    } catch (err) {
      console.error('打卡失败:', err)
      // 降级到本地存储
      const account = wx.getStorageSync('userAccount') || {}
      const checkIns = new Set(account.checkIns || [])
      checkIns.add(this.spotId)
      wx.setStorageSync('userAccount', { ...account, checkIns: Array.from(checkIns) })
      this.setData({ isCheckedIn: true })
      wx.showToast({ title: '打卡成功', icon: 'success' })
    }
  },
  previewSnapshot() {
    if (!this.data.spot || !this.data.swiperImages.length) return
    wx.previewImage({ 
      urls: this.data.swiperImages,
      current: this.data.swiperImages[this.data.currentImageIndex]
    })
  },
  // 轮播切换事件
  onSwiperChange(e) {
    const current = e.detail.current
    this.setData({ currentImageIndex: current })
  },
  async likeComment(e) {
    const userSession = wx.getStorageSync('userSession')
    if (!userSession || !userSession.loggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    const phone = userSession.phone
    const { id } = e.currentTarget.dataset
    // 确保保留 stars 数组和 isMyComment 字段
    const comments = (this.data.spot.comments || []).map(item => {
      const rating = Number(item.rating) || 0
      const validRating = (rating > 0 && rating <= 5) ? rating : 0
      const stars = item.stars || [1, 2, 3, 4, 5].map(starNum => starNum <= validRating)
      const isMyComment = item.userPhone === phone
      return {
        ...item,
        rating: validRating,
        stars: stars,
        isMyComment: isMyComment,
        // 确保保留 userPhone 字段
        userPhone: item.userPhone || ''
      }
    })
    const target = comments.find(item => item.id === id)
    if (!target) return

    const likedBy = Array.isArray(target.likedBy) ? target.likedBy.slice() : []
    const hasLiked = likedBy.includes(phone)
    let likes = target.likes || 0

    if (hasLiked) {
      // 取消点赞
      likes = Math.max(0, likes - 1)
      target.likedBy = likedBy.filter(p => p !== phone)
    } else {
      // 点赞
      likes += 1
      likedBy.push(phone)
      target.likedBy = likedBy
    }
    target.likes = likes

    const spot = { ...this.data.spot, comments }
    this.updateSpotInStorage(spot)
    this.setData({ spot })

    // 同步到云数据库（如果有 _id）
    try {
      if (target._id && dbUtils.isCloudAvailable()) {
        await dbUtils.comments.update(target._id, {
          likes,
          likedBy: target.likedBy
        })
      }
    } catch (err) {
      console.error('同步点赞状态到云数据库失败:', err)
    }
  },
  updateSpotInStorage(updatedSpot) {
    const spots = app.getScenicSpots()
    const next = spots.map(item => (item.id === updatedSpot.id ? updatedSpot : item))
    app.updateScenicSpots(next)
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
  },
  // 更新景点评分到存储和云数据库
  async updateSpotRating(updatedSpot) {
    // 更新本地存储
    this.updateSpotInStorage(updatedSpot)
    
    // 同步到云数据库
    try {
      if (updatedSpot._id && dbUtils.isCloudAvailable()) {
        await dbUtils.spots.update(updatedSpot._id, { rating: updatedSpot.rating })
      }
    } catch (err) {
      console.error('同步评分到云数据库失败:', err)
    }
  },
  handleKeywordTap(e) {
    wx.showToast({ title: e.currentTarget.dataset.word, icon: 'none' })
  },
  openReply(e) {
    const { id } = e.currentTarget.dataset
    const target = (this.data.spot.comments || []).find(item => item.id === id)
    if (!target) {
      wx.showToast({ title: '评论不存在', icon: 'none' })
      return
    }
    this.setData({
      replyVisible: true,
      replyTarget: target,
      replyContent: ''
    })
  },
  handleReplyInput(e) {
    this.setData({ replyContent: e.detail.value })
  },
  async submitReply() {
    if (!this.data.replyContent.trim()) {
      wx.showToast({ title: '请输入回复内容', icon: 'none' })
      return
    }
    
    const userSession = wx.getStorageSync('userSession')
    if (!userSession || !userSession.loggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    
    try {
      const profile = wx.getStorageSync('userProfile') || {}
      const newReply = {
        id: `reply-${Date.now()}`,
        user: profile.nickName || '匿名旅人',
        userPhone: userSession.phone || '',
        content: this.data.replyContent.trim(),
        createdAt: new Date().toLocaleString()
      }
      
      // 更新云数据库中的评论
      const comment = this.data.spot.comments.find(item => item.id === this.data.replyTarget.id)
      if (comment && comment._id) {
        const replies = comment.replies ? [...comment.replies, newReply] : [newReply]
        await dbUtils.comments.update(comment._id, { replies })
      }
      
      // 同时更新本地数据
      const comments = (this.data.spot.comments || []).map(item => {
        if (item.id === this.data.replyTarget.id) {
          const replies = item.replies ? item.replies.slice() : []
          replies.push(newReply)
          // 确保保留 stars 数组和 isMyComment 字段
          const rating = Number(item.rating) || 0
          const validRating = (rating > 0 && rating <= 5) ? rating : 0
          const stars = item.stars || [1, 2, 3, 4, 5].map(starNum => starNum <= validRating)
          const isMyComment = item.userPhone === userSession.phone
          return { ...item, replies, rating: validRating, stars, isMyComment }
        }
        // 确保所有评论都有 stars 数组和 isMyComment 字段
        const rating = Number(item.rating) || 0
        const validRating = (rating > 0 && rating <= 5) ? rating : 0
        const stars = item.stars || [1, 2, 3, 4, 5].map(starNum => starNum <= validRating)
        const isMyComment = item.userPhone === userSession.phone
        return { ...item, rating: validRating, stars, isMyComment }
      })
      const spot = { ...this.data.spot, comments }
      this.updateSpotInStorage(spot)
      this.setData({
        spot,
        replyVisible: false,
        replyContent: '',
        replyTarget: null
      })
      wx.showToast({ title: '回复成功', icon: 'success' })
    } catch (err) {
      console.error('回复失败:', err)
      // 降级到本地存储
      const profile = wx.getStorageSync('userProfile') || {}
      const comments = (this.data.spot.comments || []).map(item => {
        if (item.id === this.data.replyTarget.id) {
          const replies = item.replies ? item.replies.slice() : []
          replies.push({
            id: `reply-${Date.now()}`,
            user: profile.nickName || '匿名旅人',
            userPhone: userSession.phone || '',
            content: this.data.replyContent.trim(),
            createdAt: new Date().toLocaleString()
          })
          // 确保保留 stars 数组和 isMyComment 字段
          const rating = Number(item.rating) || 0
          const validRating = (rating > 0 && rating <= 5) ? rating : 0
          const stars = item.stars || [1, 2, 3, 4, 5].map(starNum => starNum <= validRating)
          const isMyComment = item.userPhone === userSession.phone
          return { ...item, replies, rating: validRating, stars, isMyComment }
        }
        // 确保保留 isMyComment 字段
        const isMyComment = item.userPhone === userSession.phone
        return { ...item, isMyComment }
      })
      const spot = { ...this.data.spot, comments }
      this.updateSpotInStorage(spot)
      this.setData({
        spot,
        replyVisible: false,
        replyContent: '',
        replyTarget: null
      })
      wx.showToast({ title: '回复成功', icon: 'success' })
    }
  },
  closeReply() {
    this.setData({ replyVisible: false, replyContent: '', replyTarget: null })
  },
  async deleteSpot() {
    if (!this.data.canDelete) return
    wx.showModal({
      title: '删除景点',
      content: '确定删除该景点吗？删除后不可恢复。',
      confirmText: '删除',
      confirmColor: '#ff4d4f',
      success: async (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '删除中...' })
          try {
            // 从云数据库删除
            if (this.data.spot._id) {
              await dbUtils.spots.delete(this.data.spot._id)
            }
            
            // 同时更新本地存储
            const spots = app.getScenicSpots().filter(item => item.id !== this.spotId)
            app.updateScenicSpots(spots)
            
            const userSession = wx.getStorageSync('userSession')
            if (userSession && userSession.loggedIn) {
              // 清理云数据库中的相关数据
              await dbUtils.favorites.remove(userSession.phone, this.spotId)
            }
            
            const account = wx.getStorageSync('userAccount') || {}
            const favorites = (account.favorites || []).filter(id => id !== this.spotId)
            const comments = (account.comments || []).filter(item => item.spotId !== this.spotId)
            const markers = (account.markers || []).filter(item => item.spotId !== this.spotId)
            wx.setStorageSync('userAccount', {
              ...account,
              favorites,
              comments,
              markers
            })
            
            wx.hideLoading()
            wx.showToast({ title: '已删除', icon: 'success' })
            setTimeout(() => {
              wx.switchTab({ url: '/pages/home/home' })
            }, 600)
          } catch (err) {
            console.error('删除失败:', err)
            wx.hideLoading()
            // 降级到本地存储
            const spots = app.getScenicSpots().filter(item => item.id !== this.spotId)
            app.updateScenicSpots(spots)
            const account = wx.getStorageSync('userAccount') || {}
            const favorites = (account.favorites || []).filter(id => id !== this.spotId)
            const comments = (account.comments || []).filter(item => item.spotId !== this.spotId)
            const markers = (account.markers || []).filter(item => item.spotId !== this.spotId)
            wx.setStorageSync('userAccount', {
              ...account,
              favorites,
              comments,
              markers
            })
            wx.showToast({ title: '已删除', icon: 'success' })
            setTimeout(() => {
              wx.switchTab({ url: '/pages/home/home' })
            }, 600)
          }
        }
      }
    })
  },
  async deleteComment(e) {
    const { id, spotId } = e.currentTarget.dataset
    const userSession = wx.getStorageSync('userSession')
    
    if (!userSession || !userSession.loggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    
    if (!id) {
      wx.showToast({ title: '评论ID不存在', icon: 'none' })
      return
    }
    
    // 找到要删除的评论
    const comment = (this.data.spot.comments || []).find(item => {
      const itemId = item.id || item._id
      return itemId === id
    })
    
    if (!comment) {
      wx.showToast({ title: '评论不存在', icon: 'none' })
      return
    }
    
    // 验证是否是当前用户的评论
    if (comment.userPhone !== userSession.phone) {
      wx.showToast({ title: '只能删除自己的评论', icon: 'none' })
      return
    }
    
    // 获取评论的唯一标识符
    const commentId = comment._id || comment.id
    
    wx.showModal({
      title: '删除评论',
      content: '确定要删除这条评论吗？删除后不可恢复。',
      confirmText: '删除',
      confirmColor: '#ff4d4f',
      success: async (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '删除中...' })
          try {
            // 从云数据库删除（使用 _id）
            if (comment._id && dbUtils.isCloudAvailable()) {
              await dbUtils.comments.delete(comment._id)
            }
            
            // 同时更新本地存储
            const account = wx.getStorageSync('userAccount') || {}
            const comments = (account.comments || []).filter(item => {
              const itemId = item.id || item._id
              return itemId !== commentId
            })
            wx.setStorageSync('userAccount', { ...account, comments })
            
            // 更新景点中的评论
            const updatedComments = (this.data.spot.comments || []).filter(item => {
              const itemId = item.id || item._id
              return itemId !== commentId
            })
            const spot = { ...this.data.spot, comments: updatedComments }
            this.updateSpotInStorage(spot)
            this.setData({ spot })
            
            wx.hideLoading()
            wx.showToast({ title: '已删除', icon: 'success' })
          } catch (err) {
            console.error('删除评论失败:', err)
            wx.hideLoading()
            // 降级到本地存储
            const account = wx.getStorageSync('userAccount') || {}
            const accountComments = (account.comments || []).filter(item => {
              const itemId = item.id || item._id
              return itemId !== commentId
            })
            wx.setStorageSync('userAccount', { ...account, comments: accountComments })
            
            // 更新景点中的评论
            const updatedComments = (this.data.spot.comments || []).filter(item => {
              const itemId = item.id || item._id
              return itemId !== commentId
            })
            const spot = { ...this.data.spot, comments: updatedComments }
            this.updateSpotInStorage(spot)
            this.setData({ spot })
            
            wx.showToast({ title: '已删除', icon: 'success' })
          }
        }
      }
    })
  },
  noop() {},
  // 跳转到发布页面，自动添加景点名称作为话题标签
  goToPublish() {
    if (!this.data.spot || !this.data.spot.name) return
    
    const spotName = this.data.spot.name
    wx.navigateTo({ 
      url: `/pages/publish/publish?spot=${encodeURIComponent(spotName)}` 
    })
  }
})

