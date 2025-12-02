/**
 * pages/my-comments/my-comments.js - 我的评论页面
 * 
 * 功能说明：
 * 1. 显示用户发布的所有评论列表
 * 2. 从云数据库和本地存储加载评论数据
 * 3. 点击评论跳转到对应景点详情页
 * 4. 删除评论功能
 */
const app = getApp()
const dbUtils = require('../../utils/db')
const util = require('../../utils/util')

Page({
  data: {
    myComments: []
  },
  onLoad() {
    this.loadComments()
  },
  onShow() {
    this.loadComments()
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
  async loadComments() {
    const userSession = wx.getStorageSync('userSession')
    
    try {
      if (userSession && userSession.loggedIn) {
        // 从云数据库加载数据
        let myComments = await dbUtils.comments.getUserComments(userSession.phone)
        // 确保评论中的 rating 是数字类型，并统一 id 字段，格式化日期
        myComments = myComments.map(comment => {
          let rating = comment.rating
          if (typeof rating === 'string') {
            rating = parseFloat(rating)
          }
          rating = Number(rating) || 0
          // 确保有 id 字段，优先使用 _id
          const id = comment._id || comment.id
          return {
            ...comment,
            id: id,
            rating: rating,
            createdAt: this.formatDate(comment.createdAt)
          }
        })
        this.setData({ myComments })
      } else {
        // 降级到本地存储
        const account = wx.getStorageSync('userAccount') || {}
        let myComments = account.comments || []
        // 确保评论中的 rating 是数字类型，格式化日期
        myComments = myComments.map(comment => {
          let rating = comment.rating
          if (typeof rating === 'string') {
            rating = parseFloat(rating)
          }
          rating = Number(rating) || 0
          return {
            ...comment,
            rating: rating,
            createdAt: this.formatDate(comment.createdAt)
          }
        })
        this.setData({ myComments })
      }
    } catch (err) {
      console.error('加载评论失败:', err)
      // 降级到本地存储
      const account = wx.getStorageSync('userAccount') || {}
      let myComments = account.comments || []
      // 确保评论中的 rating 是数字类型，格式化日期
      myComments = myComments.map(comment => {
        let rating = comment.rating
        if (typeof rating === 'string') {
          rating = parseFloat(rating)
        }
        rating = Number(rating) || 0
        return {
          ...comment,
          rating: rating,
          createdAt: this.formatDate(comment.createdAt)
        }
      })
      this.setData({ myComments })
    }
  },
  openComment(e) {
    const { spotId, commentId } = e.currentTarget.dataset
    wx.navigateTo({ url: `/pages/detail/detail?id=${spotId}&commentId=${commentId}` })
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
    
    // 找到要删除的评论 - 使用精确匹配
    const comment = this.data.myComments.find(item => {
      const itemId = item.id || item._id
      return itemId === id
    })
    
    if (!comment) {
      wx.showToast({ title: '评论不存在', icon: 'none' })
      return
    }
    
    // 获取评论的唯一标识符
    const commentId = comment._id || comment.id
    const commentIdForFilter = commentId || id
    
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
              return itemId !== commentIdForFilter
            })
            wx.setStorageSync('userAccount', { ...account, comments })
            
            // 更新景点中的评论
            const spots = app.getScenicSpots()
            const updatedSpots = spots.map(spot => {
              if (spot.id === spotId) {
                const updatedComments = (spot.comments || []).filter(comment => {
                  const itemId = comment.id || comment._id
                  return itemId !== commentIdForFilter
                })
                return { ...spot, comments: updatedComments }
              }
              return spot
            })
            app.updateScenicSpots(updatedSpots)
            
            wx.hideLoading()
            wx.showToast({ title: '已删除', icon: 'success' })
            
            // 重新加载评论列表
            this.loadComments()
          } catch (err) {
            console.error('删除评论失败:', err)
            wx.hideLoading()
            // 降级到本地存储
            const account = wx.getStorageSync('userAccount') || {}
            const comments = (account.comments || []).filter(item => {
              const itemId = item.id || item._id
              return itemId !== commentIdForFilter
            })
            wx.setStorageSync('userAccount', { ...account, comments })
            
            // 更新景点中的评论
            const spots = app.getScenicSpots()
            const updatedSpots = spots.map(spot => {
              if (spot.id === spotId) {
                const updatedComments = (spot.comments || []).filter(comment => {
                  const itemId = comment.id || comment._id
                  return itemId !== commentIdForFilter
                })
                return { ...spot, comments: updatedComments }
              }
              return spot
            })
            app.updateScenicSpots(updatedSpots)
            
            wx.showToast({ title: '已删除', icon: 'success' })
            this.loadComments()
          }
        }
      }
    })
  }
})

