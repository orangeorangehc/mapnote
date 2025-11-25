const app = getApp()

Page({
  data: {
    query: '',
    results: []
  },
  onLoad() {
    this.spots = app.getScenicSpots()
    this.setData({ results: this.spots })
  },
  handleInput(e) {
    const query = e.detail.value.trim()
    const results = this.spots.filter(item => {
      return (
        item.name.includes(query) ||
        item.address.includes(query) ||
        (item.keywords || []).some(k => k.includes(query))
      )
    })
    this.setData({ query, results })
  },
  openDetail(e) {
    const { id } = e.currentTarget.dataset
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}` })
  }
})

