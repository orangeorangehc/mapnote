/**
 * app.js - 小程序主入口文件
 * 
 * 功能说明：
 * 1. 初始化微信云开发环境
 * 2. 管理全局数据（景点数据、用户信息等）
 * 3. 提供全局方法和数据存储接口
 * 4. 处理应用启动时的数据初始化
 */
const { defaultSpots, defaultUserProfile } = require('./utils/data')
const dbUtils = require('./utils/db')

App({
  /**
   * 小程序启动时执行
   * 初始化云开发环境并加载初始数据
   */
  onLaunch() {
    // 初始化云开发环境
    // 检查基础库版本是否支持云开发
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力')
    } else {
      wx.cloud.init({
        // env 参数说明：
        //   env 参数决定接下来小程序发起的云开发调用（wx.cloud.xxx）会默认请求到哪个云环境的资源
        //   此处请填入环境 ID, 环境 ID 可打开云控制台查看
        //   如不填则使用默认环境（第一个创建的环境）
        env: 'cloud1-7gfewo2i14d22ef1',
        traceUser: true, // 是否在将用户访问记录到用户管理中，在控制台中可见
      })
    }

    // 初始化数据 - 优先从云数据库加载，失败则使用本地存储
    this.initData()
  },
  
  /**
   * 初始化应用数据
   * 加载策略：优先使用本地存储确保功能可用，然后尝试从云数据库同步
   */
  async initData() {
    // 优先使用本地存储，确保功能可用
    const storedSpots = wx.getStorageSync('scenicSpots')
    if (!storedSpots || !storedSpots.length) {
      // 如果本地没有景点数据，使用默认数据
      wx.setStorageSync('scenicSpots', defaultSpots)
      this.globalData.scenicSpots = defaultSpots
    } else {
      // 使用本地存储的景点数据
      this.globalData.scenicSpots = storedSpots
    }
    
    // 尝试从云数据库同步（可选，不影响功能）
    // 如果云数据库可用，尝试同步最新数据
    if (dbUtils.isCloudAvailable()) {
      try {
        const spots = await dbUtils.spots.getAll()
        if (spots && spots.length > 0) {
          // 云数据库有数据，更新本地存储和全局数据
          this.globalData.scenicSpots = spots
          wx.setStorageSync('scenicSpots', spots)
        } else if (!storedSpots || !storedSpots.length) {
          // 如果云数据库为空且本地也没有，初始化默认数据到云数据库
          await this.initDefaultSpots(defaultSpots)
        }
      } catch (err) {
        console.error('云数据库同步失败，使用本地存储:', err)
      }
    }

    // 初始化用户资料
    const profile = wx.getStorageSync('userProfile') || defaultUserProfile
    this.globalData.userProfile = profile

    // 初始化用户账户信息（如果不存在）
    const account = wx.getStorageSync('userAccount')
    if (!account) {
      wx.setStorageSync('userAccount', {
        phone: '',
        password: '',
        favorites: [],      // 收藏列表
        comments: [],        // 评论列表
        markers: [],         // 标记列表
        checkIns: []         // 打卡记录
      })
    }
  },

  /**
   * 初始化默认景点到云数据库
   * @param {Array} spots - 默认景点数据数组
   */
  async initDefaultSpots(spots) {
    try {
      // 遍历默认景点，逐个添加到云数据库
      for (const spot of spots) {
        await dbUtils.spots.add(spot)
      }
      console.log('默认景点数据已初始化到云数据库')
    } catch (err) {
      console.error('初始化默认景点失败:', err)
    }
  },

  /**
   * 全局数据对象
   * 存储应用级别的共享数据
   */
  globalData: {
    userProfile: null,        // 用户资料信息
    scenicSpots: defaultSpots, // 景点列表数据
    currentUser: null         // 当前登录用户信息
  },
  
  /**
   * 设置用户资料
   * 采用增量合并策略，避免覆盖已有字段（如背景图片等）
   * @param {Object} profile - 要更新的用户资料对象
   */
  setUserProfile(profile) {
    // 统一入口：对 userProfile 做"增量合并"，避免把已有的背景等字段覆盖丢失
    const oldProfile =
      wx.getStorageSync('userProfile') ||
      this.globalData.userProfile ||
      {}
    const merged = { ...oldProfile, ...profile }

    // 更新全局数据和本地存储
    this.globalData.userProfile = merged
    wx.setStorageSync('userProfile', merged)
  },
  
  /**
   * 更新景点列表
   * 同时更新本地存储和全局数据，异步同步到云数据库
   * @param {Array} spots - 新的景点列表
   */
  async updateScenicSpots(spots) {
    // 同时更新本地存储和云数据库
    wx.setStorageSync('scenicSpots', spots)
    this.globalData.scenicSpots = spots
    
    // 异步同步到云数据库（不阻塞UI）
    try {
      // 这里可以添加批量更新逻辑
      // 为了简化，我们主要依赖添加新景点时的云数据库操作
    } catch (err) {
      console.error('同步景点到云数据库失败:', err)
    }
  },
  
  /**
   * 获取景点列表
   * 优先从全局数据获取，其次从本地存储获取，最后返回空数组
   * @returns {Array} 景点列表数组
   */
  getScenicSpots() {
    return this.globalData.scenicSpots || wx.getStorageSync('scenicSpots') || []
  },

  /**
   * 设置当前登录用户
   * @param {Object} user - 用户信息对象
   */
  setCurrentUser(user) {
    this.globalData.currentUser = user
    wx.setStorageSync('currentUser', user)
  },

  /**
   * 获取当前登录用户
   * @returns {Object|null} 当前登录用户信息，未登录返回null
   */
  getCurrentUser() {
    return this.globalData.currentUser || wx.getStorageSync('currentUser')
  }
})
