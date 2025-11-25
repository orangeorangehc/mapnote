const app = getApp()

Page({
  data: {
    spot: null,
    isFavorite: false,
    isCheckedIn: false,
    focusedCommentId: '',
    replyVisible: false,
    replyTarget: null,
    replyContent: '',
    canDelete: false
  },
  onLoad(options) {
    this.spotId = options.id
    this.focusedCommentId = options.commentId || ''
    this.loadSpot()
  },
  onShow() {
    if (this.spotId) {
      this.loadSpot()
    }
  },
  loadSpot() {
    const spots = app.getScenicSpots()
    const spot = spots.find(item => item.id === this.spotId) || null
    if (!spot) {
      wx.showToast({ title: '未找到景点', icon: 'none' })
      return
    }
    const account = wx.getStorageSync('userAccount') || {}
    const favorites = account.favorites || []
    const checkIns = account.checkIns || []
    const markers = account.markers || []
    this.setData({
      spot: {
        ...spot,
        comments: spot.comments || [],
        keywords: spot.keywords || []
      },
      isFavorite: favorites.includes(spot.id),
      isCheckedIn: checkIns.includes(spot.id),
      canDelete: markers.some(item => item.spotId === spot.id)
    })
  },
  toggleFavorite() {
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
  },
  goComment() {
    wx.navigateTo({ url: `/pages/comment/comment?id=${this.spotId}` })
  },
  goCheckIn() {
    if (this.data.isCheckedIn) {
      wx.showToast({ title: '已打卡', icon: 'none' })
      return
    }
    const account = wx.getStorageSync('userAccount') || {}
    const checkIns = new Set(account.checkIns || [])
    checkIns.add(this.spotId)
    wx.setStorageSync('userAccount', { ...account, checkIns: Array.from(checkIns) })
    this.setData({ isCheckedIn: true })
    wx.showToast({ title: '打卡成功', icon: 'success' })
  },
  previewSnapshot() {
    if (!this.data.spot) return
    wx.previewImage({ urls: [this.data.spot.snapshot] })
  },
  likeComment(e) {
    const { id } = e.currentTarget.dataset
    const comments = (this.data.spot.comments || []).map(item => ({ ...item }))
    const target = comments.find(item => item.id === id)
    if (!target) return
    target.likes = (target.likes || 0) + 1
    const spot = { ...this.data.spot, comments }
    this.updateSpotInStorage(spot)
    this.setData({ spot })
  },
  updateSpotInStorage(updatedSpot) {
    const spots = app.getScenicSpots()
    const next = spots.map(item => (item.id === updatedSpot.id ? updatedSpot : item))
    app.updateScenicSpots(next)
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
  submitReply() {
    if (!this.data.replyContent.trim()) {
      wx.showToast({ title: '请输入回复内容', icon: 'none' })
      return
    }
    const profile = wx.getStorageSync('userProfile') || {}
    const comments = (this.data.spot.comments || []).map(item => {
      if (item.id === this.data.replyTarget.id) {
        const replies = item.replies ? item.replies.slice() : []
        replies.push({
          id: `reply-${Date.now()}`,
          user: profile.nickName || '匿名旅人',
          content: this.data.replyContent.trim(),
          createdAt: new Date().toLocaleString()
        })
        return { ...item, replies }
      }
      return item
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
  },
  closeReply() {
    this.setData({ replyVisible: false, replyContent: '', replyTarget: null })
  },
  deleteSpot() {
    if (!this.data.canDelete) return
    wx.showModal({
      title: '删除景点',
      content: '确定删除该景点吗？删除后不可恢复。',
      confirmText: '删除',
      confirmColor: '#ff4d4f',
      success: res => {
        if (res.confirm) {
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
    })
  },
  noop() {}
})

