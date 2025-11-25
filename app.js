// app.js
const { defaultSpots, defaultUserProfile } = require('./utils/data')

App({
  onLaunch() {
    const storedSpots = wx.getStorageSync('scenicSpots')
    if (!storedSpots || !storedSpots.length) {
      wx.setStorageSync('scenicSpots', defaultSpots)
      this.globalData.scenicSpots = defaultSpots
    } else {
      this.globalData.scenicSpots = storedSpots
    }

    const profile = wx.getStorageSync('userProfile') || defaultUserProfile
    this.globalData.userProfile = profile

    const account = wx.getStorageSync('userAccount')
    if (!account) {
      wx.setStorageSync('userAccount', {
        phone: '',
        password: '',
        favorites: [],
        comments: [],
        markers: [],
        checkIns: []
      })
    }
  },
  globalData: {
    userProfile: null,
    scenicSpots: defaultSpots
  },
  setUserProfile(profile) {
    this.globalData.userProfile = profile
    wx.setStorageSync('userProfile', profile)
  },
  updateScenicSpots(spots) {
    wx.setStorageSync('scenicSpots', spots)
    this.globalData.scenicSpots = spots
  },
  getScenicSpots() {
    return this.globalData.scenicSpots || wx.getStorageSync('scenicSpots') || []
  }
})
