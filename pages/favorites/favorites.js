/**
 * pages/favorites/favorites.js - 我的收藏页面
 * 
 * 功能说明：
 * 1. 显示用户收藏的景点列表
 * 2. 从云数据库和本地存储加载收藏数据
 * 3. 点击收藏项跳转到景点详情页
 * 4. 取消收藏功能
 */
const app = getApp()
const dbUtils = require('../../utils/db')

Page({
  data: {
    favorites: []
  },
  onShow() {
    this.loadFavorites()
  },
  async loadFavorites() {
    const userSession = wx.getStorageSync('userSession')
    if (!userSession || !userSession.loggedIn) {
      this.setData({ favorites: [] })
      return
    }
    
    try {
      // 从云数据库获取收藏列表
      const favoriteIds = await dbUtils.favorites.getUserFavorites(userSession.phone)
      
      // 从云数据库或本地存储获取景点详情
      const allSpots = app.getScenicSpots()
      const favorites = allSpots.filter(spot => favoriteIds.includes(spot.id))
      
      this.setData({ favorites })
    } catch (err) {
      console.error('加载收藏失败:', err)
      // 降级到本地存储
      const account = wx.getStorageSync('userAccount') || {}
      const ids = account.favorites || []
      const spots = app.getScenicSpots()
      const favorites = spots.filter(spot => ids.includes(spot.id))
      this.setData({ favorites })
    }
  },
  openDetail(e) {
    const { id } = e.currentTarget.dataset
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}` })
  },
  async removeFavorite(e) {
    const { id } = e.currentTarget.dataset
    const userSession = wx.getStorageSync('userSession')
    if (!userSession || !userSession.loggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    
    try {
      await dbUtils.favorites.remove(userSession.phone, id)
      
      // 同时更新本地存储
      const account = wx.getStorageSync('userAccount') || {}
      const ids = (account.favorites || []).filter(item => item !== id)
      wx.setStorageSync('userAccount', { ...account, favorites: ids })
      
      this.loadFavorites()
      wx.showToast({ title: '已取消收藏', icon: 'none' })
    } catch (err) {
      console.error('取消收藏失败:', err)
      // 降级到本地存储
      const account = wx.getStorageSync('userAccount') || {}
      const ids = (account.favorites || []).filter(item => item !== id)
      wx.setStorageSync('userAccount', { ...account, favorites: ids })
      this.loadFavorites()
      wx.showToast({ title: '已取消收藏', icon: 'none' })
    }
  }
})

