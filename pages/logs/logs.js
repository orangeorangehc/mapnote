/**
 * pages/logs/logs.js - 日志页面（未使用）
 * 
 * 功能说明：
 * 这是微信小程序默认生成的日志页面，实际应用中未使用
 * 可以保留作为参考或删除
 */
const util = require('../../utils/util.js')

Page({
  data: {
    logs: []
  },
  onLoad() {
    this.setData({
      logs: (wx.getStorageSync('logs') || []).map(log => {
        return {
          date: util.formatTime(new Date(log)),
          timeStamp: log
        }
      })
    })
  }
})
