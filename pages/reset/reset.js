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
  sendCode() {
    if (this.data.countdown > 0) return
    if (!/^1[3-9]\d{9}$/.test(this.data.phone)) {
      wx.showToast({ title: '请输入有效手机号', icon: 'none' })
      return
    }
    const code = (Math.floor(Math.random() * 9000) + 1000).toString()
    this.setData({ sentCode: code, countdown: 60 })
    wx.showToast({ title: `验证码：${code}`, icon: 'none' })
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
  handleReset() {
    const { phone, code, sentCode, password, confirmPassword } = this.data
    const stored = wx.getStorageSync('userAccount') || {}
    if (!stored.phone) {
      wx.showToast({ title: '请先完成注册', icon: 'none' })
      return
    }
    if (stored.phone !== phone) {
      wx.showToast({ title: '手机号不匹配', icon: 'none' })
      return
    }
    if (!sentCode || code !== sentCode) {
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
    wx.setStorageSync('userAccount', {
      ...stored,
      password
    })
    wx.showToast({ title: '密码修改成功！' })
    setTimeout(() => {
      wx.navigateBack()
    }, 800)
  }
})

