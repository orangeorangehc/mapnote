/**
 * pages/mark/mark.js - 标记地点页面
 * 
 * 功能说明：
 * 1. 在地图上标记新地点
 * 2. 选择已有景点进行标记
 * 3. 添加新景点（名称、地址、描述、关键词、图片）
 * 4. 标记保存到云数据库和本地存储
 */
const app = getApp()
const dbUtils = require('../../utils/db')

Page({
  data: {
    lat: 0,
    lng: 0,
    nearbySpots: [],
    mode: 'select',
    form: {
      name: '',
      address: '',
      desc: '',
      keywords: '',
      snapshots: []
    }
  },
  onLoad(options) {
    wx.setNavigationBarTitle({ title: '标记地点' })
    const lat = Number(options.lat) || 0
    const lng = Number(options.lng) || 0
    this.setData({ lat, lng })
    this.findNearby()
  },
  findNearby() {
    const spots = app.getScenicSpots()
    const nearbySpots = spots.filter(item => {
      return (
        Math.abs(item.lat - this.data.lat) < 0.02 &&
        Math.abs(item.lng - this.data.lng) < 0.02
      )
    })
    this.setData({ nearbySpots })
  },
  chooseExisting(e) {
    const { id } = e.currentTarget.dataset
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}` })
  },
  switchToNew() {
    this.setData({ mode: 'new' })
  },
  chooseSnapshot() {
    const remaining = 3 - this.data.form.snapshots.length
    if (remaining <= 0) {
      wx.showToast({ title: '最多只能上传3张照片', icon: 'none' })
      return
    }
    wx.chooseImage({
      count: remaining,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: ({ tempFilePaths }) => {
        const newSnapshots = [...this.data.form.snapshots, ...tempFilePaths].slice(0, 3)
        this.setData({
          form: { ...this.data.form, snapshots: newSnapshots }
        })
      }
    })
  },
  removeSnapshot(e) {
    const { index } = e.currentTarget.dataset
    const snapshots = [...this.data.form.snapshots]
    snapshots.splice(index, 1)
    this.setData({
      form: { ...this.data.form, snapshots }
    })
  },
  handleInput(e) {
    const { field } = e.currentTarget.dataset
    this.setData({ form: { ...this.data.form, [field]: e.detail.value } })
  },
  // 如果需要并且云能力可用，把本地图片上传到云存储，返回可跨设备访问的链接及 fileID
  async ensureCloudImage(path) {
    const result = {
      url: path,
      fileID: ''
    }
    if (!path || !path.startsWith('wxfile://')) return result
    if (!wx.cloud || typeof wx.cloud.uploadFile !== 'function') return result
    try {
      const res = await wx.cloud.uploadFile({
        cloudPath: `snapshots/${Date.now()}-${Math.floor(Math.random() * 10000)}.jpg`,
        filePath: path
      })
      const fileID = res.fileID
      result.fileID = fileID || ''
      if (!fileID || typeof wx.cloud.getTempFileURL !== 'function') {
        result.url = fileID || path
        return result
      }
      // 转成临时 https 地址，确保任何设备都能直接用 <image src> 显示
      const urlRes = await wx.cloud.getTempFileURL({
        fileList: [fileID]
      })
      const list = urlRes.fileList || []
      if (list[0] && list[0].tempFileURL) {
        result.url = list[0].tempFileURL
        return result
      }
      result.url = fileID || path
      return result
    } catch (err) {
      console.error('上传封面图片到云存储失败，使用本地路径回退:', err)
      return result
    }
  },
  // 批量上传图片到云存储
  async ensureCloudImages(paths) {
    if (!paths || !paths.length) return []
    const tasks = paths.map(path => this.ensureCloudImage(path))
    return Promise.all(tasks)
  },
  async submitMark() {
    const { name, address, desc, keywords, snapshots } = this.data.form
    if (!name.trim() || !address.trim() || !desc.trim()) {
      wx.showToast({ title: '请完善信息', icon: 'none' })
      return
    }
    
    const userSession = wx.getStorageSync('userSession')
    if (!userSession || !userSession.loggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }

    wx.showLoading({ title: '提交中...' })
    
    const id = `spot-${Date.now()}`
    try {
      // 如果选择了本地图片，优先上传到云存储，保证其他设备也能访问
      const uploadedSnapshots = await this.ensureCloudImages(snapshots || [])
      const snapshotUrls = uploadedSnapshots.map(item => item.url || item).filter(Boolean)
      const snapshotFileIDs = uploadedSnapshots.map(item => item.fileID || '').filter(Boolean)
      
      // 第一张作为主图（兼容旧版本）
      const snapshotUrl = snapshotUrls[0] || `https://picsum.photos/seed/${id}/600/320`
      const snapshotFileID = snapshotFileIDs[0] || ''
      
      const newSpot = {
        id,
        name: name.trim(),
        address: address.trim(),
        lat: this.data.lat,
        lng: this.data.lng,
        snapshot: snapshotUrl, // 保留第一张作为snapshot，向后兼容
        snapshotFileID: snapshotFileID,
        snapshots: snapshotUrls, // 新增snapshots数组
        snapshotFileIDs: snapshotFileIDs, // 新增snapshotFileIDs数组
        rating: 0,
        review: desc.trim(),
        keywords: keywords.split(/[，,\\s]+/).filter(Boolean),
        tags: ['用户标记'],
        stories: 0,
        comments: []
      }
      
      // 添加到云数据库
      const spotId = await dbUtils.spots.add(newSpot)
      newSpot._id = spotId || id
      
      // 同时更新本地存储
      const spots = app.getScenicSpots()
      app.updateScenicSpots([...spots, newSpot])

      // 添加标记记录到云数据库
      await dbUtils.markers.add({
        userPhone: userSession.phone,
        spotId: id,
        name: newSpot.name,
        address: newSpot.address,
        desc: desc.trim()
      })

      // 同时更新本地存储
      const account = wx.getStorageSync('userAccount') || {}
      const markers = account.markers || []
      markers.unshift({
        id,
        name: newSpot.name,
        address: newSpot.address,
        desc: desc.trim(),
        createdAt: new Date().toLocaleString(),
        spotId: id
      })
      wx.setStorageSync('userAccount', { ...account, markers })

      wx.hideLoading()
      wx.showToast({ title: '标记成功！' })
      setTimeout(() => {
        wx.navigateBack()
      }, 800)
    } catch (err) {
      console.error('标记失败:', err)
      wx.hideLoading()
      // 降级到本地存储
      const id = `spot-${Date.now()}`
      const snapshotUrls = (snapshots || []).length > 0 ? snapshots : [`https://picsum.photos/seed/${id}/600/320`]
      const newSpot = {
        id,
        name: name.trim(),
        address: address.trim(),
        lat: this.data.lat,
        lng: this.data.lng,
        snapshot: snapshotUrls[0] || `https://picsum.photos/seed/${id}/600/320`,
        snapshotFileID: '',
        snapshots: snapshotUrls,
        snapshotFileIDs: [],
        rating: 0,
        review: desc.trim(),
        keywords: keywords.split(/[，,\\s]+/).filter(Boolean),
        tags: ['用户标记'],
        stories: 0,
        comments: []
      }
      const spots = app.getScenicSpots()
      app.updateScenicSpots([...spots, newSpot])
      
      const account = wx.getStorageSync('userAccount') || {}
      const markers = account.markers || []
      markers.unshift({
        id,
        name: newSpot.name,
        address: newSpot.address,
        desc: desc.trim(),
        createdAt: new Date().toLocaleString(),
        spotId: id
      })
      wx.setStorageSync('userAccount', { ...account, markers })
      
      wx.showToast({ title: '标记成功！' })
      setTimeout(() => {
        wx.navigateBack()
      }, 800)
    }
  }
})

