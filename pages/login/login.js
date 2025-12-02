/**
 * pages/login/login.js - 登录页面
 * 
 * 功能说明：
 * 1. 用户登录功能（支持手机号+密码登录）
 * 2. 支持微信授权获取头像昵称
 * 3. 支持自定义头像昵称
 * 4. 登录信息同步到云数据库
 * 5. 提供注册和重置密码入口
 */
const app = getApp()
const dbUtils = require('../../utils/db')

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
  generateExplorerName(seed) {
    const rand = Math.floor(1000 + Math.random() * 9000)
    if (seed && typeof seed === 'string' && seed.length >= 4) {
      return `探寻者${seed.slice(-4)}`
    }
    return `探寻者${rand}`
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
  handleLogoTap() {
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
    // 和现有 userProfile 合并，保留已经设置好的背景等其它字段
    const oldProfile =
      wx.getStorageSync('userProfile') ||
      (app.globalData && app.globalData.userProfile) ||
      {}
    const merged = { ...oldProfile, ...profile }

    app.setUserProfile(merged)

    this.setData({
      avatarUrl: merged.avatarUrl,
      nickName: merged.nickName,
      customNickName: merged.nickName,
      customAvatar: merged.avatarUrl
    })
  },
  handleFieldInput(e) {
    const { field } = e.currentTarget.dataset
    this.setData({ [field]: e.detail.value })
  },
  async handleLogin() {
    if (this.data.loading) return
    const account = this.data.account.trim()
    const password = this.data.password.trim()
    if (!account || !password) {
      this.setData({ tips: '请输入账号和密码' })
      return
    }
    
    this.setData({ loading: true, tips: '' })
    
    // 优先检查本地存储（确保注册后能立即登录）
    const stored = wx.getStorageSync('userAccount')
    if (stored && stored.phone === account) {
      if (stored.password === password) {
        // 本地存储验证成功
        const nickName = stored.nickName || this.generateExplorerName(stored.phone)
        const avatarUrl = stored.avatarUrl || 'https://picsum.photos/seed/default-avatar/120/120'
        const backgroundUrl = stored.backgroundUrl || ''
        const backgroundFileID = stored.backgroundFileID || ''

        app.setCurrentUser({
          phone: stored.phone,
          nickName,
          avatarUrl
        })

        // 确保 userAccount 完整并包含 phone（用于后续检查账号匹配）
        wx.setStorageSync('userAccount', {
          ...stored,
          phone: stored.phone,
          avatarUrl,
          nickName,
          backgroundUrl,
          backgroundFileID
        })

        // 设置用户资料：在旧的 userProfile 基础上合并，避免清空已设置的背景等字段
        const oldProfileLocal =
          wx.getStorageSync('userProfile') ||
          (app.globalData && app.globalData.userProfile) ||
          {}
        const mergedLocal = {
          ...oldProfileLocal,
          avatarUrl,
          nickName,
          // 只有当账号里真的有背景数据时才覆盖本地的背景
          ...(backgroundUrl ? { backgroundUrl } : {}),
          ...(backgroundFileID ? { backgroundFileID } : {})
        }
        app.setUserProfile(mergedLocal)
        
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
        
        // 尝试同步到云数据库（后台操作，不影响登录）
        if (dbUtils.isCloudAvailable()) {
          try {
            const cloudUser = await dbUtils.users.findByPhone(account)
            if (!cloudUser) {
              // 如果云数据库中没有，尝试创建
              await dbUtils.users.create({
                phone: stored.phone,
                password: stored.password,
                nickName,
                avatarUrl: stored.avatarUrl || 'https://picsum.photos/seed/default-avatar/120/120',
                backgroundUrl: backgroundUrl || '',
                backgroundFileID: backgroundFileID || ''
              })
            } else {
              // 如果云数据库中有用户，但本地有背景图片，更新云数据库
              if (backgroundFileID && (!cloudUser.backgroundFileID || cloudUser.backgroundFileID !== backgroundFileID)) {
                await dbUtils.users.update(account, {
                  backgroundUrl: backgroundUrl || '',
                  backgroundFileID: backgroundFileID || ''
                })
              }
            }
          } catch (err) {
            console.error('同步用户到云数据库失败:', err)
            // 忽略错误，不影响登录
          }
        }
        return
      } else {
        this.setData({ tips: '密码不正确', loading: false })
        return
      }
    }
    
    // 如果本地存储中没有，尝试从云数据库查找
    try {
      const user = await dbUtils.users.findByPhone(account)
      if (!user) {
        this.setData({ tips: '账号不存在，请确认手机号', loading: false })
        return
      }
      if (user.password !== password) {
        this.setData({ tips: '密码不正确', loading: false })
        return
      }
      
      // 登录成功，保存用户信息（以云端数据为准，如果没有则回落到默认值）
      const nickName = user.nickName || this.generateExplorerName(user.phone)
      const avatarUrl = user.avatarUrl || 'https://picsum.photos/seed/default-avatar/120/120'
      const backgroundUrl = user.backgroundUrl || ''
      const backgroundFileID = user.backgroundFileID || ''

      app.setCurrentUser({
        phone: user.phone,
        nickName,
        avatarUrl
      })
      
      // 同步到本地存储（包含背景图片信息）
      wx.setStorageSync('userAccount', {
        phone: user.phone,
        password: user.password,
        nickName,
        avatarUrl,
        backgroundUrl,
        backgroundFileID
      })
      
      // 设置用户资料：在旧的 userProfile 基础上合并，避免清空已设置的背景等字段
      const oldProfileCloud =
        wx.getStorageSync('userProfile') ||
        (app.globalData && app.globalData.userProfile) ||
        {}
      const mergedCloud = {
        ...oldProfileCloud,
        avatarUrl,
        nickName,
        ...(backgroundUrl ? { backgroundUrl } : {}),
        ...(backgroundFileID ? { backgroundFileID } : {})
      }
      app.setUserProfile(mergedCloud)
      
      wx.showToast({ title: '登录成功' })
      wx.setStorageSync('userSession', {
        loggedIn: true,
        phone: user.phone,
        lastLogin: Date.now()
      })
      
      setTimeout(() => {
        wx.switchTab({ url: '/pages/home/home' })
        this.setData({ loading: false })
      }, 500)
    } catch (err) {
      console.error('登录失败:', err)
      // 如果云数据库也找不到，提示用户
      this.setData({ tips: '账号不存在，请先注册', loading: false })
    }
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

