/**
 * pages/my-markers/my-markers.js - 我的标记页面
 * 
 * 功能说明：
 * 1. 显示用户标记的所有地点列表
 * 2. 从云数据库和本地存储加载标记数据
 * 3. 点击标记跳转到对应景点详情页
 * 4. 删除标记功能
 */
const app = getApp()
const dbUtils = require('../../utils/db')
const util = require('../../utils/util')

Page({
  data: {
    myMarkers: []
  },
  onLoad() {
    this.loadMarkers()
  },
  onShow() {
    this.loadMarkers()
  },
  // 格式化日期
  formatDate(dateValue) {
    if (!dateValue) return ''
    // 如果是字符串且已经是格式化好的，直接返回
    if (typeof dateValue === 'string' && dateValue.length > 0 && !dateValue.includes('object')) {
      return dateValue
    }
    // 如果是Date对象
    if (dateValue instanceof Date) {
      return util.formatTime(dateValue)
    }
    // 如果是时间戳（数字）
    if (typeof dateValue === 'number') {
      return util.formatTime(new Date(dateValue))
    }
    // 如果是对象（可能是云数据库的日期对象），尝试转换为Date
    if (typeof dateValue === 'object' && dateValue !== null) {
      // 尝试获取时间戳
      if (dateValue.getTime) {
        return util.formatTime(new Date(dateValue.getTime()))
      }
      // 如果是云数据库的日期对象，可能有其他属性
      if (dateValue.constructor && dateValue.constructor.name === 'Date') {
        return util.formatTime(new Date(dateValue))
      }
      // 如果无法转换，返回空字符串
      return ''
    }
    return ''
  },
  async loadMarkers() {
    const userSession = wx.getStorageSync('userSession')
    
    try {
      if (userSession && userSession.loggedIn) {
        let myMarkers = await dbUtils.markers.getUserMarkers(userSession.phone)
        // 过滤掉已删除的景点
        myMarkers = await this.filterValidMarkers(myMarkers)
        // 格式化日期
        myMarkers = myMarkers.map(marker => ({
          ...marker,
          createdAt: this.formatDate(marker.createdAt)
        }))
        this.setData({ myMarkers })
      } else {
        // 降级到本地存储
        const account = wx.getStorageSync('userAccount') || {}
        let myMarkers = account.markers || []
        // 过滤掉已删除的景点
        myMarkers = await this.filterValidMarkers(myMarkers)
        // 格式化日期
        myMarkers = myMarkers.map(marker => ({
          ...marker,
          createdAt: this.formatDate(marker.createdAt)
        }))
        this.setData({ myMarkers })
      }
    } catch (err) {
      console.error('加载标记失败:', err)
      // 降级到本地存储
      const account = wx.getStorageSync('userAccount') || {}
      let myMarkers = account.markers || []
      // 过滤掉已删除的景点
      myMarkers = await this.filterValidMarkers(myMarkers)
      // 格式化日期
      myMarkers = myMarkers.map(marker => ({
        ...marker,
        createdAt: this.formatDate(marker.createdAt)
      }))
      this.setData({ myMarkers })
    }
  },
  openMarker(e) {
    const { spotId } = e.currentTarget.dataset
    if (spotId) {
      wx.navigateTo({ url: `/pages/detail/detail?id=${spotId}` })
    }
  },
  // 过滤掉已删除的景点标记
  async filterValidMarkers(markers) {
    if (!markers || markers.length === 0) return []
    
    // 获取所有现有的景点
    let allSpots = []
    try {
      // 优先从云数据库获取
      if (dbUtils.isCloudAvailable()) {
        allSpots = await dbUtils.spots.getAll()
      }
      // 如果云数据库为空或失败，使用本地存储
      if (!allSpots || allSpots.length === 0) {
        allSpots = app.getScenicSpots()
      }
    } catch (err) {
      console.error('获取景点列表失败:', err)
      allSpots = app.getScenicSpots()
    }
    
    // 创建景点ID集合，方便快速查找
    const spotIds = new Set(allSpots.map(spot => spot.id))
    
    // 过滤掉那些 spotId 对应的景点不存在的标记
    return markers.filter(marker => {
      return marker.spotId && spotIds.has(marker.spotId)
    })
  }
})

