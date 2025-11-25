const app = getApp()

Page({
  data: {
    profile: {},
    myComments: [],
    myMarkers: [],
    activeTab: 'comments',
    customVisible: false,
    customNickName: '',
    customAvatar: '',
    heroName: '旅行者',
    heroAvatar: '',
    heroGreeting: '',
    heroStats: {
      spots: 0,
      favorites: 0,
      markers: 0
    }
  },
  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().updateSelected(3)
    }
    this.refreshProfile()
  },
  refreshProfile() {
    const profile = wx.getStorageSync('userProfile') || app.globalData.userProfile || {}
    const account = wx.getStorageSync('userAccount') || {}
    this.setData({
      profile,
      myComments: account.comments || [],
      myMarkers: account.markers || []
    })
    this.updateHeroPanel(profile, account)
  },
  switchTab(e) {
    this.setData({ activeTab: e.currentTarget.dataset.tab })
  },
  editProfile() {
    wx.showActionSheet({
      itemList: ['更换微信头像昵称', '自定义'],
      success: ({ tapIndex }) => {
        if (tapIndex === 0) {
          wx.getUserProfile({
            desc: '用于展示个人信息',
            success: ({ userInfo }) => {
              this.saveProfile(userInfo.avatarUrl, userInfo.nickName)
            }
          })
        } else {
          this.setData({
            customVisible: true,
            customNickName: this.data.profile.nickName,
            customAvatar: this.data.profile.avatarUrl
          })
        }
      }
    })
  },
  handleCustomNick(e) {
    this.setData({ customNickName: e.detail.value })
  },
  chooseAvatar() {
    wx.chooseImage({
      count: 1,
      success: ({ tempFilePaths }) => {
        this.setData({ customAvatar: tempFilePaths[0] })
      }
    })
  },
  saveCustom() {
    if (!this.data.customNickName.trim()) {
      wx.showToast({ title: '请输入昵称', icon: 'none' })
      return
    }
    this.saveProfile(this.data.customAvatar || this.data.profile.avatarUrl, this.data.customNickName.trim())
    this.setData({ customVisible: false })
  },
  closeCustom() {
    this.setData({ customVisible: false })
  },
  saveProfile(avatarUrl, nickName) {
    const profile = { avatarUrl, nickName }
    app.setUserProfile(profile)
    this.setData({ profile })
    wx.showToast({ title: '已更新' })
  },
  openComment(e) {
    const { spotId, commentId } = e.currentTarget.dataset
    wx.navigateTo({ url: `/pages/detail/detail?id=${spotId}&commentId=${commentId}` })
  },
  openMarker(e) {
    const { spotId } = e.currentTarget.dataset
    if (spotId) {
      wx.navigateTo({ url: `/pages/detail/detail?id=${spotId}` })
    }
  },
  updateHeroPanel(profile, account) {
    const heroName = profile.nickName || '旅行者'
    const heroAvatar = profile.avatarUrl || 'https://picsum.photos/seed/hero/120/120'
    const heroStats = {
      spots: app.getScenicSpots().length,
      favorites: (account.favorites || []).length,
      markers: (account.markers || []).length
    }
    this.setData({
      heroName,
      heroAvatar,
      heroGreeting: this.getGreeting(heroName),
      heroStats
    })
  },
  getGreeting(name) {
    const hour = new Date().getHours()
    if (hour < 6) return `夜行者 · ${name}`
    if (hour < 12) return `早安 · ${name}`
    if (hour < 18) return `午后探索 · ${name}`
    return `夜色旅人 · ${name}`
  },
  noop() {}
})

