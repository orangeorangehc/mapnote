const app = getApp()

Page({
  data: {
    lat: 0,
    lng: 0,
    nearbySpots: [],
    mode: 'select',
    form: {
      name: '',
      address: '',
      desc: '',
      keywords: '',
      snapshot: ''
    }
  },
  onLoad(options) {
    wx.setNavigationBarTitle({ title: '标记地点' })
    const lat = Number(options.lat) || 0
    const lng = Number(options.lng) || 0
    this.setData({ lat, lng })
    this.findNearby()
  },
  findNearby() {
    const spots = app.getScenicSpots()
    const nearbySpots = spots.filter(item => {
      return (
        Math.abs(item.lat - this.data.lat) < 0.02 &&
        Math.abs(item.lng - this.data.lng) < 0.02
      )
    })
    this.setData({ nearbySpots })
  },
  chooseExisting(e) {
    const { id } = e.currentTarget.dataset
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}` })
  },
  switchToNew() {
    this.setData({ mode: 'new' })
  },
  chooseSnapshot() {
    wx.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: ({ tempFilePaths }) => {
        this.setData({
          form: { ...this.data.form, snapshot: tempFilePaths[0] }
        })
      }
    })
  },
  removeSnapshot() {
    this.setData({
      form: { ...this.data.form, snapshot: '' }
    })
  },
  handleInput(e) {
    const { field } = e.currentTarget.dataset
    this.setData({ form: { ...this.data.form, [field]: e.detail.value } })
  },
  submitMark() {
    const { name, address, desc, keywords, snapshot } = this.data.form
    if (!name.trim() || !address.trim() || !desc.trim()) {
      wx.showToast({ title: '请完善信息', icon: 'none' })
      return
    }
    const id = `spot-${Date.now()}`
    const newSpot = {
      id,
      name: name.trim(),
      address: address.trim(),
      lat: this.data.lat,
      lng: this.data.lng,
      snapshot: snapshot || `https://picsum.photos/seed/${id}/600/320`,
      rating: 0,
      review: desc.trim(),
      keywords: keywords.split(/[，,\\s]+/).filter(Boolean),
      tags: ['用户标记'],
      stories: 0,
      comments: []
    }
    const spots = app.getScenicSpots()
    app.updateScenicSpots([...spots, newSpot])

    const account = wx.getStorageSync('userAccount') || {}
    const markers = account.markers || []
    markers.unshift({
      id,
      name: newSpot.name,
      address: newSpot.address,
      desc: desc.trim(),
      createdAt: new Date().toLocaleString(),
      spotId: id
    })
    wx.setStorageSync('userAccount', { ...account, markers })

    wx.showToast({ title: '标记成功！' })
    setTimeout(() => {
      wx.navigateBack()
    }, 800)
  }
})

