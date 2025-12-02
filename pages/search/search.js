/**
 * pages/search/search.js - 搜索页面
 * 
 * 功能说明：
 * 1. 搜索景点（按名称、地址、关键词）
 * 2. 实时搜索结果展示
 * 3. 点击结果跳转到景点详情页
 */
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

