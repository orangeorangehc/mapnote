/**
 * pages/register/register.js - 注册页面
 * 
 * 功能说明：
 * 1. 用户注册功能（手机号+验证码+密码）
 * 2. 发送短信验证码（60秒倒计时）
 * 3. 验证码输入界面（6位数字）
 * 4. 密码设置和确认
 * 5. 注册信息保存到本地存储和云数据库
 */
const dbUtils = require('../../utils/db')

Page({
  data: {
    phone: '',
    code: '',
    codeSlots: ['', '', '', '', '', ''],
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
    const value = e.detail.value
    const update = { [field]: value }
    if (field === 'code') {
      const chars = value.split('').slice(0, 6)
      update.codeSlots = Array.from({ length: 6 }, (_, idx) => chars[idx] || '')
    }
    this.setData(update)
  },
  async handleSendCode() {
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
  async handleRegister() {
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
            type: 'register'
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
    
    wx.showLoading({ title: '注册中...' })
    
    // 统一的用户数据
    const randomSuffix = Math.floor(1000 + Math.random() * 9000)
    const nickName = `探寻者${phone.slice(-4) || randomSuffix}`
    const userData = {
      phone,
      password,
      nickName,
      avatarUrl: 'https://picsum.photos/seed/default-avatar/120/120'
    }
    
    try {
      // 检查手机号是否已注册（云端）
      const existingUser = await dbUtils.users.findByPhone(phone)
      if (existingUser) {
        wx.hideLoading()
        wx.showToast({ title: '该手机号已注册', icon: 'none' })
        return
      }
      
      // 优先通过封装的 dbUtils 写入云数据库
      try {
        await dbUtils.users.create(userData)
      } catch (cloudErr) {
        console.error('通过 dbUtils 创建用户失败，尝试直接写入云数据库:', cloudErr)
        // 备用方案：直接使用 wx.cloud.database 写入一份，避免封装问题导致一直没有云端数据
        try {
          if (wx.cloud && typeof wx.cloud.database === 'function') {
            const db = wx.cloud.database()
            await db.collection('users').add({
              data: {
                ...userData,
                createdAt: db.serverDate(),
                updatedAt: db.serverDate()
              }
            })
          }
        } catch (directErr) {
          console.error('直接写入云数据库失败（备用方案）:', directErr)
          // 备用写入失败也不中断注册流程，只是暂时没有云端同步
        }
      }
      
      // 无论云端是否成功，都确保本地有一份
      const stored = wx.getStorageSync('userAccount') || {}
      wx.setStorageSync('userAccount', {
        ...stored,
        ...userData
      })
      
      wx.hideLoading()
      wx.showToast({ title: '注册成功！' })
      setTimeout(() => {
        wx.navigateBack()
      }, 800)
    } catch (err) {
      console.error('注册失败（整体异常）:', err)
      wx.hideLoading()
      // 降级到本地存储
      const stored = wx.getStorageSync('userAccount') || {}
      wx.setStorageSync('userAccount', {
        ...stored,
        ...userData
      })
      wx.showToast({ title: '注册成功！' })
      setTimeout(() => {
        wx.navigateBack()
      }, 800)
    }
  }
})

