const app = getApp()

Page({
  data: {
    avatarUrl: '',
    nickName: '',
    account: '',
    password: '',
    tips: '',
    customEditorVisible: false,
    customNickName: '',
    customAvatar: '',
    loading: false
  },
  onLoad() {
    this.bootstrapProfile()
  },
  onShow() {
    this.bootstrapProfile()
  },
  bootstrapProfile() {
    const profile = wx.getStorageSync('userProfile') || app.globalData.userProfile || {}
    this.setData({
      avatarUrl: profile.avatarUrl || 'https://picsum.photos/seed/default-avatar/120/120',
      nickName: profile.nickName || '未登录游客',
      customNickName: profile.nickName || '',
      customAvatar: profile.avatarUrl || ''
    })
  },
  handleAvatarTap() {
    wx.showActionSheet({
      itemList: ['使用微信头像昵称', '自定义头像昵称'],
      success: ({ tapIndex }) => {
        if (tapIndex === 0) {
          this.authorizeByWeChat()
        } else {
          this.setData({ customEditorVisible: true })
        }
      }
    })
  },
  authorizeByWeChat() {
    wx.getUserProfile({
      desc: '用于完善个人资料',
      success: ({ userInfo }) => {
        this.persistProfile({
          avatarUrl: userInfo.avatarUrl,
          nickName: userInfo.nickName
        })
      },
      fail: () => {
        wx.showToast({ title: '已取消授权', icon: 'none' })
      }
    })
  },
  handleCustomNickInput(e) {
    this.setData({ customNickName: e.detail.value })
  },
  handleChooseAvatar() {
    wx.chooseImage({
      count: 1,
      success: ({ tempFilePaths }) => {
        this.setData({ customAvatar: tempFilePaths[0] })
      }
    })
  },
  saveCustomProfile() {
    if (!this.data.customNickName.trim()) {
      wx.showToast({ title: '请输入昵称', icon: 'none' })
      return
    }
    this.persistProfile({
      avatarUrl: this.data.customAvatar || this.data.avatarUrl,
      nickName: this.data.customNickName.trim()
    })
    this.setData({ customEditorVisible: false })
  },
  persistProfile(profile) {
    app.setUserProfile(profile)
    this.setData({
      avatarUrl: profile.avatarUrl,
      nickName: profile.nickName,
      customNickName: profile.nickName,
      customAvatar: profile.avatarUrl
    })
  },
  handleFieldInput(e) {
    const { field } = e.currentTarget.dataset
    this.setData({ [field]: e.detail.value })
  },
  handleLogin() {
    if (this.data.loading) return
    const account = this.data.account.trim()
    const password = this.data.password.trim()
    if (!account || !password) {
      this.setData({ tips: '请输入账号和密码' })
      return
    }
    const stored = wx.getStorageSync('userAccount')
    if (!stored || !stored.phone) {
      this.setData({ tips: '请先注册账号' })
      return
    }
    if (stored.phone !== account) {
      this.setData({ tips: '账号不存在，请确认手机号' })
      return
    }
    if (stored.password !== password) {
      this.setData({ tips: '密码不正确' })
      return
    }
    this.setData({ loading: true, tips: '' })
    wx.showToast({ title: '登录成功' })
    wx.setStorageSync('userSession', {
      loggedIn: true,
      phone: stored.phone,
      lastLogin: Date.now()
    })
    setTimeout(() => {
      wx.switchTab({ url: '/pages/home/home' })
      this.setData({ loading: false })
    }, 500)
  },
  goRegister() {
    wx.navigateTo({ url: '/pages/register/register' })
  },
  goReset() {
    wx.navigateTo({ url: '/pages/reset/reset' })
  },
  closeCustomEditor() {
    this.setData({ customEditorVisible: false })
  }
})

