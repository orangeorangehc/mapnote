/**
 * pages/edit/edit.js - 编辑景点页面
 * 
 * 功能说明：
 * 1. 编辑已有景点的信息（名称、地址、描述、关键词、图片）
 * 2. 修改景点图片
 * 3. 保存修改到云数据库和本地存储
 */
const app = getApp()
const dbUtils = require('../../utils/db')

Page({
  data: {
    spotId: '',
    spot: null,
    form: {
      name: '',
      address: '',
      desc: '',
      keywords: '',
      snapshots: []
    }
  },
  onLoad(options) {
    wx.setNavigationBarTitle({ title: '修改景点' })
    this.spotId = options.id
    this.loadSpot()
  },
  async loadSpot() {
    try {
      // 优先从云数据库加载
      let spot = await dbUtils.spots.getById(this.spotId)
      if (!spot) {
        // 降级到本地存储
        const spots = app.getScenicSpots()
        spot = spots.find(item => item.id === this.spotId) || null
      }
      
      if (!spot) {
        wx.showToast({ title: '未找到景点', icon: 'none' })
        setTimeout(() => {
          wx.navigateBack()
        }, 1500)
        return
      }
      
      // 检查是否有权限修改
      const userSession = wx.getStorageSync('userSession')
      if (!userSession || !userSession.loggedIn) {
        wx.showToast({ title: '请先登录', icon: 'none' })
        setTimeout(() => {
          wx.navigateBack()
        }, 1500)
        return
      }
      
      // 检查是否是标记人
      const userMarkers = await dbUtils.markers.getUserMarkers(userSession.phone)
      const canEdit = userMarkers.some(item => item.spotId === this.spotId)
      
      if (!canEdit) {
        // 降级到本地存储检查
        const account = wx.getStorageSync('userAccount') || {}
        const markers = account.markers || []
        const canEditLocal = markers.some(item => item.spotId === this.spotId)
        if (!canEditLocal) {
          wx.showToast({ title: '无权限修改', icon: 'none' })
          setTimeout(() => {
            wx.navigateBack()
          }, 1500)
          return
        }
      }
      
      // 填充表单数据
      const snapshots = spot.snapshots && spot.snapshots.length > 0 
        ? spot.snapshots 
        : (spot.snapshot ? [spot.snapshot] : [])
      
      this.setData({
        spot,
        form: {
          name: spot.name || '',
          address: spot.address || '',
          desc: spot.review || '',
          keywords: (spot.keywords || []).join(' '),
          snapshots: snapshots
        }
      })
    } catch (err) {
      console.error('加载景点失败:', err)
      wx.showToast({ title: '加载失败', icon: 'none' })
      setTimeout(() => {
        wx.navigateBack()
      }, 1500)
    }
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
  // 如果需要并且云能力可用，把本地图片上传到云存储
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
      console.error('上传图片到云存储失败，使用本地路径回退:', err)
      return result
    }
  },
  // 批量上传图片到云存储
  async ensureCloudImages(paths) {
    if (!paths || !paths.length) return []
    const tasks = paths.map(path => this.ensureCloudImage(path))
    return Promise.all(tasks)
  },
  async submitEdit() {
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

    wx.showLoading({ title: '保存中...' })
    
    try {
      // 处理图片：区分已有图片和新上传的图片
      const existingImages = snapshots.filter(img => !img.startsWith('wxfile://'))
      const newImages = snapshots.filter(img => img.startsWith('wxfile://'))
      
      // 上传新图片到云存储
      const uploadedNewImages = await this.ensureCloudImages(newImages)
      const newImageUrls = uploadedNewImages.map(item => item.url || item).filter(Boolean)
      const newImageFileIDs = uploadedNewImages.map(item => item.fileID || '').filter(Boolean)
      
      // 合并已有图片和新图片
      const allSnapshots = [...existingImages, ...newImageUrls]
      const allSnapshotFileIDs = [...(this.data.spot.snapshotFileIDs || []), ...newImageFileIDs]
      
      // 第一张作为主图（兼容旧版本）
      const snapshotUrl = allSnapshots[0] || this.data.spot.snapshot
      const snapshotFileID = allSnapshotFileIDs[0] || this.data.spot.snapshotFileID || ''
      
      const updatedSpot = {
        ...this.data.spot,
        name: name.trim(),
        address: address.trim(),
        review: desc.trim(),
        keywords: keywords.split(/[，,\\s]+/).filter(Boolean),
        snapshot: snapshotUrl,
        snapshotFileID: snapshotFileID,
        snapshots: allSnapshots,
        snapshotFileIDs: allSnapshotFileIDs
      }
      
      // 更新云数据库
      if (updatedSpot._id && dbUtils.isCloudAvailable()) {
        await dbUtils.spots.update(updatedSpot._id, {
          name: updatedSpot.name,
          address: updatedSpot.address,
          review: updatedSpot.review,
          keywords: updatedSpot.keywords,
          snapshot: updatedSpot.snapshot,
          snapshotFileID: updatedSpot.snapshotFileID,
          snapshots: updatedSpot.snapshots,
          snapshotFileIDs: updatedSpot.snapshotFileIDs,
          updatedAt: new Date()
        })
      }
      
      // 更新本地存储
      const spots = app.getScenicSpots()
      const updated = spots.map(item => 
        item.id === this.spotId ? updatedSpot : item
      )
      app.updateScenicSpots(updated)

      wx.hideLoading()
      wx.showToast({ title: '修改成功', icon: 'success' })
      setTimeout(() => {
        wx.navigateBack()
      }, 800)
    } catch (err) {
      console.error('修改失败:', err)
      wx.hideLoading()
      // 降级到本地存储
      const updatedSpot = {
        ...this.data.spot,
        name: name.trim(),
        address: address.trim(),
        review: desc.trim(),
        keywords: keywords.split(/[，,\\s]+/).filter(Boolean),
        snapshots: snapshots,
        snapshot: snapshots[0] || this.data.spot.snapshot
      }
      const spots = app.getScenicSpots()
      const updated = spots.map(item => 
        item.id === this.spotId ? updatedSpot : item
      )
      app.updateScenicSpots(updated)
      
      wx.showToast({ title: '修改成功', icon: 'success' })
      setTimeout(() => {
        wx.navigateBack()
      }, 800)
    }
  },
  async deleteSpot() {
    wx.showModal({
      title: '删除景点',
      content: '确定删除该景点吗？删除后不可恢复。',
      confirmText: '删除',
      confirmColor: '#ff4d4f',
      success: async (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '删除中...' })
          try {
            // 从云数据库删除
            if (this.data.spot._id && dbUtils.isCloudAvailable()) {
              await dbUtils.spots.delete(this.data.spot._id)
            }
            
            // 同时更新本地存储
            const spots = app.getScenicSpots().filter(item => item.id !== this.spotId)
            app.updateScenicSpots(spots)
            
            const userSession = wx.getStorageSync('userSession')
            if (userSession && userSession.loggedIn) {
              // 清理云数据库中的相关数据
              await dbUtils.favorites.remove(userSession.phone, this.spotId)
              await dbUtils.markers.remove(userSession.phone, this.spotId)
            }
            
            const account = wx.getStorageSync('userAccount') || {}
            const favorites = (account.favorites || []).filter(id => id !== this.spotId)
            const comments = (account.comments || []).filter(item => item.spotId !== this.spotId)
            const markers = (account.markers || []).filter(item => item.spotId !== this.spotId)
            wx.setStorageSync('userAccount', {
              ...account,
              favorites,
              comments,
              markers
            })
            
            wx.hideLoading()
            wx.showToast({ title: '已删除', icon: 'success' })
            setTimeout(() => {
              wx.switchTab({ url: '/pages/home/home' })
            }, 600)
          } catch (err) {
            console.error('删除失败:', err)
            wx.hideLoading()
            // 降级到本地存储
            const spots = app.getScenicSpots().filter(item => item.id !== this.spotId)
            app.updateScenicSpots(spots)
            const account = wx.getStorageSync('userAccount') || {}
            const favorites = (account.favorites || []).filter(id => id !== this.spotId)
            const comments = (account.comments || []).filter(item => item.spotId !== this.spotId)
            const markers = (account.markers || []).filter(item => item.spotId !== this.spotId)
            wx.setStorageSync('userAccount', {
              ...account,
              favorites,
              comments,
              markers
            })
            wx.showToast({ title: '已删除', icon: 'success' })
            setTimeout(() => {
              wx.switchTab({ url: '/pages/home/home' })
            }, 600)
          }
        }
      }
    })
  }
})

