/**
 * pages/reset/reset.js - 重置密码页面
 * 
 * 功能说明：
 * 1. 通过手机号和验证码重置密码
 * 2. 发送短信验证码（60秒倒计时）
 * 3. 验证码验证
 * 4. 更新密码到云数据库和本地存储
 */
const dbUtils = require('../../utils/db')

Page({
  data: {
    phone: '',
    code: '',
    sentCode: '',
    password: '',
    confirmPassword: '',
    countdown: 0,
    timer: null
  },
  onUnload() {
    this.clearTimer()
  },
  handleInput(e) {
    const { field } = e.currentTarget.dataset
    this.setData({ [field]: e.detail.value })
  },
  async sendCode() {
    if (this.data.countdown > 0) return
    if (!/^1[3-9]\d{9}$/.test(this.data.phone)) {
      wx.showToast({ title: '请输入有效手机号', icon: 'none' })
      return
    }

    // 纯本地模式：直接生成 6 位验证码并弹窗，不调用云函数
    const code = Math.floor(100000 + Math.random() * 900000).toString()
    this.setData({ sentCode: code, countdown: 60 })
    wx.showModal({
      title: '验证码',
      content: `验证码：${code}`,
      showCancel: false
    })

    this.clearTimer()
    const timer = setInterval(() => {
      const current = this.data.countdown - 1
      this.setData({ countdown: current })
      if (current <= 0) {
        this.clearTimer()
      }
    }, 1000)
    this.setData({ timer })
  },
  clearTimer() {
    if (this.data.timer) {
      clearInterval(this.data.timer)
      this.setData({ timer: null, countdown: 0 })
    }
  },
  async handleReset() {
    const { phone, code, sentCode, password, confirmPassword } = this.data
    
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      wx.showToast({ title: '请输入有效手机号', icon: 'none' })
      return
    }
    if (!code || code.length !== 6) {
      wx.showToast({ title: '请输入6位验证码', icon: 'none' })
      return
    }
    
    // 验证验证码
    let codeValid = false
    if (sentCode && code === sentCode) {
      // 本地验证码（降级模式）
      codeValid = true
    } else {
      // 调用云函数验证验证码
      try {
        const verifyRes = await wx.cloud.callFunction({
          name: 'verifySmsCode',
          data: {
            phone,
            code,
            type: 'reset'
          }
        })
        codeValid = verifyRes.result.success
        if (!codeValid) {
          wx.showToast({ title: verifyRes.result.message || '验证码不正确', icon: 'none' })
          return
        }
      } catch (err) {
        console.error('验证码验证失败:', err)
        // 降级：使用本地验证码
        if (sentCode && code === sentCode) {
          codeValid = true
        } else {
          wx.showToast({ title: '验证码不正确', icon: 'none' })
          return
        }
      }
    }
    
    if (!codeValid) {
      wx.showToast({ title: '验证码不正确', icon: 'none' })
      return
    }
    if (password.length < 6) {
      wx.showToast({ title: '密码至少6位', icon: 'none' })
      return
    }
    if (password !== confirmPassword) {
      wx.showToast({ title: '两次密码不一致', icon: 'none' })
      return
    }
    
    wx.showLoading({ title: '修改中...' })
    
    try {
      // 检查用户是否存在
      const user = await dbUtils.users.findByPhone(phone)
      if (!user) {
        wx.hideLoading()
        wx.showToast({ title: '手机号未注册', icon: 'none' })
        return
      }
      
      // 更新云数据库中的密码
      await dbUtils.users.update(phone, { password })
      
      // 同时更新本地存储
      const stored = wx.getStorageSync('userAccount') || {}
      wx.setStorageSync('userAccount', {
        ...stored,
        phone,
        password
      })
      
      wx.hideLoading()
      wx.showToast({ title: '密码修改成功！' })
      setTimeout(() => {
        wx.navigateBack()
      }, 800)
    } catch (err) {
      console.error('修改密码失败:', err)
      wx.hideLoading()
      // 降级到本地存储
      const stored = wx.getStorageSync('userAccount') || {}
      if (!stored.phone) {
        wx.showToast({ title: '请先完成注册', icon: 'none' })
        return
      }
      if (stored.phone !== phone) {
        wx.showToast({ title: '手机号不匹配', icon: 'none' })
        return
      }
      wx.setStorageSync('userAccount', {
        ...stored,
        password
      })
      wx.showToast({ title: '密码修改成功！' })
      setTimeout(() => {
        wx.navigateBack()
      }, 800)
    }
  }
})

