/**
 * pages/profile/profile.js - 个人中心页面
 * 
 * 功能说明：
 * 1. 显示用户资料（头像、昵称、背景图）
 * 2. 显示统计数据（景点、收藏、标记、打卡）
 * 3. 编辑个人资料（头像、昵称、背景）
 * 4. 跳转到各个功能页面（我的收藏、我的评论、我的标记、我的打卡、我的帖子）
 * 5. 退出登录功能
 * 
 * 注意：个人资料（头像/昵称/背景）保存在本地存储，不关联账号
 */
const app = getApp()

Page({
  data: {
    profile: {
      avatarUrl: 'https://picsum.photos/seed/hero/120/120',
      nickName: '旅行者',
      backgroundUrl: ''
    },
    heroName: '旅行者',
    heroAvatar: 'https://picsum.photos/seed/hero/120/120',
    heroGreeting: '欢迎 · 旅行者',
    heroStats: {
      spots: 0,
      favorites: 0,
      markers: 0,
      checkIns: 0
    },
    customVisible: false,
    customNickName: '',
    customAvatar: '',
    backgroundKey: 0
  },

  onLoad() {
    this.loadLocalProfile()
    this.updateStatsFromLocal()
  },

  onShow() {
    // 重新展示页面时刷新一次统计数据
    this.updateStatsFromLocal()
  },

  // 从本地存储加载头像 / 昵称 / 背景（背景在 wxml 里固定，这里主要管头像和昵称）
  loadLocalProfile() {
    const defaultProfile = {
      avatarUrl: 'https://picsum.photos/seed/hero/120/120',
      nickName: '旅行者',
      backgroundUrl: ''
    }

    const avatar = wx.getStorageSync('profileAvatarPath') || defaultProfile.avatarUrl
    const nick = wx.getStorageSync('profileNickName') || defaultProfile.nickName
    const bg = wx.getStorageSync('profileBackgroundPath') || defaultProfile.backgroundUrl

    const profile = {
      avatarUrl: avatar,
      nickName: nick,
      backgroundUrl: bg
    }

    this.setData({
      profile,
      heroAvatar: avatar,
      heroName: nick,
      heroGreeting: this.getGreeting(nick)
    })
  },

  // ========= 头像 / 昵称 =========

  editProfile() {
    this.setData({
      customVisible: true,
      customNickName: this.data.profile.nickName,
      customAvatar: this.data.profile.avatarUrl
    })
  },

  handleCustomNick(e) {
    this.setData({ customNickName: e.detail.value })
  },

  chooseAvatar() {
    wx.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: ({ tempFilePaths }) => {
        this.setData({ customAvatar: tempFilePaths[0] })
      }
    })
  },

  saveCustom() {
    const nick = (this.data.customNickName || '').trim()
    if (!nick) {
      wx.showToast({ title: '请输入昵称', icon: 'none' })
      return
    }
    const avatarPath = this.data.customAvatar || this.data.profile.avatarUrl
    this.saveAvatarAndNick(avatarPath, nick, true)
    this.setData({ customVisible: false })
  },

  closeCustom() {
    this.setData({ customVisible: false })
  },

  // 主页面直接点头像也可以换头像
  changeAvatar() {
    wx.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: ({ tempFilePaths }) => {
        const tempPath = tempFilePaths[0]
        const nick = this.data.profile.nickName || '旅行者'
        this.saveAvatarAndNick(tempPath, nick, true)
      }
    })
  },

  // 统一保存头像和昵称：先 saveFile 再写入 storage + setData，避免闪回
  saveAvatarAndNick(path, nickName, isTempPath) {
    const doUpdate = (finalPath) => {
      const profile = {
        ...this.data.profile,
        avatarUrl: finalPath,
        nickName
      }

      wx.setStorageSync('profileAvatarPath', finalPath)
      wx.setStorageSync('profileNickName', nickName)

      this.setData({
        profile,
        heroAvatar: finalPath,
        heroName: nickName,
        heroGreeting: this.getGreeting(nickName)
      })

      wx.showToast({ title: '已更新' })
    }

    if (isTempPath || path.startsWith('wxfile://')) {
      wx.saveFile({
        tempFilePath: path,
        success: (res) => doUpdate(res.savedFilePath),
        fail: () => doUpdate(path)
      })
    } else {
      doUpdate(path)
    }
  },

  // ========= 个人主页背景（本地存路径，可扩展为可换背景） =========

  changeBackground() {
    wx.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: ({ tempFilePaths }) => {
        const tempPath = tempFilePaths[0]

        const doUpdate = (finalPath) => {
          const profile = {
            ...this.data.profile,
            backgroundUrl: finalPath
          }

          wx.setStorageSync('profileBackgroundPath', finalPath)

          this.setData({
            profile,
            backgroundKey: Date.now()
          })

          wx.showToast({ title: '背景已更新' })
        }

        wx.saveFile({
          tempFilePath: tempPath,
          success: (res) => doUpdate(res.savedFilePath),
          fail: () => doUpdate(tempPath)
        })
      }
    })
  },

  // ========= 其它 =========

  getGreeting(name) {
    const hour = new Date().getHours()
    if (hour < 6) return `夜行者 · ${name}`
    if (hour < 12) return `早安 · ${name}`
    if (hour < 18) return `午后探索 · ${name}`
    return `夜色旅人 · ${name}`
  },

  noop() {},

  onImageError(e) {
    console.error('背景图片加载失败:', e)
  },

  // 从本地 userAccount 里统计旅途数据
  updateStatsFromLocal() {
    const account = wx.getStorageSync('userAccount') || {}
    const favorites = account.favorites || []
    const markers = account.markers || []
    const checkIns = account.checkIns || []

    let spots = 0
    try {
      if (app && typeof app.getScenicSpots === 'function') {
        spots = app.getScenicSpots().length || 0
      }
    } catch (e) {
      console.error('获取景点总数失败:', e)
    }

    this.setData({
      heroStats: {
        spots,
        favorites: favorites.length,
        markers: markers.length,
        checkIns: checkIns.length
      }
    })
  },

  goFavorites() {
    wx.navigateTo({ url: '/pages/favorites/favorites' })
  },
  goMyComments() {
    wx.navigateTo({ url: '/pages/my-comments/my-comments' })
  },
  goMyMarkers() {
    wx.navigateTo({ url: '/pages/my-markers/my-markers' })
  },
  goMyCheckIns() {
    wx.navigateTo({ url: '/pages/my-check-ins/my-check-ins' })
  },
  goMyPosts() {
    wx.navigateTo({ url: '/pages/my-posts/my-posts' })
  }
})

