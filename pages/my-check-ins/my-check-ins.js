/**
 * pages/my-check-ins/my-check-ins.js - 我的打卡页面
 * 
 * 功能说明：
 * 1. 显示用户的所有打卡记录列表
 * 2. 从云数据库和本地存储加载打卡数据
 * 3. 点击打卡记录跳转到对应景点详情页
 */
const app = getApp()
const dbUtils = require('../../utils/db')

Page({
  data: {
    checkIns: []
  },
  onShow() {
    this.loadCheckIns()
  },
  async loadCheckIns() {
    const userSession = wx.getStorageSync('userSession')
    if (!userSession || !userSession.loggedIn) {
      this.setData({ checkIns: [] })
      return
    }
    
    try {
      // 从云数据库获取打卡列表
      const checkInIds = await dbUtils.checkIns.getUserCheckIns(userSession.phone)
      
      // 从云数据库或本地存储获取景点详情
      const allSpots = app.getScenicSpots()
      const checkIns = allSpots.filter(spot => checkInIds.includes(spot.id))
      
      this.setData({ checkIns })
    } catch (err) {
      console.error('加载打卡失败:', err)
      // 降级到本地存储
      const account = wx.getStorageSync('userAccount') || {}
      const ids = account.checkIns || []
      const spots = app.getScenicSpots()
      const checkIns = spots.filter(spot => ids.includes(spot.id))
      this.setData({ checkIns })
    }
  },
  openDetail(e) {
    const { id } = e.currentTarget.dataset
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}` })
  },
  async removeCheckIn(e) {
    const { id } = e.currentTarget.dataset
    const userSession = wx.getStorageSync('userSession')
    if (!userSession || !userSession.loggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    
    try {
      await dbUtils.checkIns.remove(userSession.phone, id)
      
      // 同时更新本地存储
      const account = wx.getStorageSync('userAccount') || {}
      const ids = (account.checkIns || []).filter(item => item !== id)
      wx.setStorageSync('userAccount', { ...account, checkIns: ids })
      
      this.loadCheckIns()
      wx.showToast({ title: '已取消打卡', icon: 'none' })
    } catch (err) {
      console.error('取消打卡失败:', err)
      // 降级到本地存储
      const account = wx.getStorageSync('userAccount') || {}
      const ids = (account.checkIns || []).filter(item => item !== id)
      wx.setStorageSync('userAccount', { ...account, checkIns: ids })
      this.loadCheckIns()
      wx.showToast({ title: '已取消打卡', icon: 'none' })
    }
  }
})

