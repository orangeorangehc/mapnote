const app = getApp()

Page({
  data: {
    favorites: []
  },
  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().updateSelected(1)
    }
    this.loadFavorites()
  },
  loadFavorites() {
    const account = wx.getStorageSync('userAccount') || {}
    const ids = account.favorites || []
    const spots = app.getScenicSpots()
    const favorites = spots.filter(spot => ids.includes(spot.id))
    this.setData({ favorites })
  },
  openDetail(e) {
    const { id } = e.currentTarget.dataset
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}` })
  },
  removeFavorite(e) {
    const { id } = e.currentTarget.dataset
    const account = wx.getStorageSync('userAccount') || {}
    const ids = (account.favorites || []).filter(item => item !== id)
    wx.setStorageSync('userAccount', { ...account, favorites: ids })
    this.loadFavorites()
    wx.showToast({ title: '已取消收藏', icon: 'none' })
  }
})

