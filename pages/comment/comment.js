const app = getApp()

Page({
  data: {
    spotId: '',
    content: '',
    recommend: true,
    images: []
  },
  onLoad(options) {
    this.setData({ spotId: options.id })
    const spots = app.getScenicSpots()
    this.spot = spots.find(item => item.id === options.id) || null
  },
  handleInput(e) {
    this.setData({ content: e.detail.value })
  },
  toggleRecommend(e) {
    this.setData({ recommend: e.currentTarget.dataset.value === 'true' })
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
  submit() {
    if (!this.spot) {
      wx.showToast({ title: '景点不存在', icon: 'none' })
      return
    }
    if (!this.data.content.trim()) {
      wx.showToast({ title: '请输入内容', icon: 'none' })
      return
    }
    const profile = wx.getStorageSync('userProfile') || {}
    const comment = {
      id: `comment-${Date.now()}`,
      spotId: this.spot.id,
      spotName: this.spot.name,
      user: profile.nickName || '匿名旅人',
      avatar: profile.avatarUrl || 'https://picsum.photos/seed/avatar/80/80',
      content: this.data.content.trim(),
      recommend: this.data.recommend,
      images: this.data.images,
      likes: 0,
      replies: [],
      createdAt: new Date().toLocaleString()
    }
    const spots = app.getScenicSpots()
    const updated = spots.map(item => {
      if (item.id === this.spot.id) {
        const nextComments = [comment, ...(item.comments || [])]
        return { ...item, comments: nextComments }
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
})

