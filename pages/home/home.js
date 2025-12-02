/**
 * pages/home/home.js - 首页（地图页面）
 * 
 * 功能说明：
 * 1. 显示地图和景点标记
 * 2. 获取用户当前位置并显示附近景点
 * 3. 点击标记查看景点详情
 * 4. 支持搜索、标记、话题跳转等功能
 * 5. 计算并显示景点评分
 */
const app = getApp()
const dbUtils = require('../../utils/db')

// 地图标记图标路径
const MARKER_ICON = '/assets/marker-spot.svg'    // 景点标记图标
const FOCUS_ICON = '/assets/marker-focus.svg'    // 当前位置聚焦图标

Page({
  data: {
    latitude: 23.099994,
    longitude: 113.32452,
    userLatitude: null,
    userLongitude: null,
    pinLatitude: null,
    pinLongitude: null,
    scale: 13,
    markers: [],
    circles: [],
    currentSpot: null,
    showKeywords: false,
    keywordCloud: [],
    locationReady: false,
    nearbyCandidates: [],
    showNearbyPanel: false
  },
  onLoad() {
    this.mapCtx = wx.createMapContext('main-map', this)
    this.baseMarkers = []
    this.selectionMarker = null
    this.markerSpotMap = {}
    this.justTappedMarker = false
    this.markerTapTimer = null
    this.bootstrapData()
    this.fetchLocation()
  },
  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().updateSelected(0)
    }
    this.bootstrapData()
  },
  bootstrapData() {
    // 优先使用本地存储，确保功能可用
    const spots = app.getScenicSpots()
    this.renderMarkers(spots)
    
    // 尝试从云数据库同步（可选，不影响功能）
    if (dbUtils.isCloudAvailable()) {
      dbUtils.spots.getAll().then(cloudSpots => {
        if (cloudSpots && cloudSpots.length > 0) {
          app.updateScenicSpots(cloudSpots)
          this.renderMarkers(cloudSpots)
        }
      }).catch(err => {
        console.error('云数据库同步失败:', err)
      })
    }
  },
  renderMarkers(spots) {
    this.markerSpotMap = {}
    const markers = spots.map((spot, index) => {
      const markerId = index + 1
      this.markerSpotMap[markerId] = spot
      return {
        id: markerId,
      latitude: spot.lat,
      longitude: spot.lng,
      title: spot.name,
      width: 40,
      height: 56,
      iconPath: MARKER_ICON,
      anchor: {
        x: 0.5,
        y: 1
      },
      callout: {
        content: `${index + 1}. ${spot.name}`,
        color: '#1f66ff',
        fontSize: 12,
        borderRadius: 16,
        padding: 6,
        display: 'BYCLICK',
        bgColor: '#ffffff'
      }
      }
    })
    this.baseMarkers = markers
    this.refreshMarkers()
  },
  refreshMarkers() {
    const combined = this.selectionMarker ? [...this.baseMarkers, this.selectionMarker] : [...this.baseMarkers]
    this.setData({ markers: combined })
  },
  fetchLocation() {
    wx.getSetting({
      success: ({ authSetting }) => {
        if (authSetting['scope.userLocation']) {
          this.obtainLocation()
        } else {
          wx.authorize({
            scope: 'scope.userLocation',
            success: () => this.obtainLocation(),
            fail: () => {
              wx.showModal({
                title: '需要定位权限',
                content: '开启定位后才能显示当前位置及附近景点，是否前往设置开启？',
                confirmText: '去设置',
                success: res => {
                  if (res.confirm) {
                    wx.openSetting()
                  } else {
                    wx.showToast({ title: '已使用默认位置', icon: 'none' })
                  }
                }
              })
            }
          })
        }
      },
      fail: () => {
        this.obtainLocation()
      }
    })
  },
  obtainLocation() {
    wx.getLocation({
      type: 'gcj02',
      success: ({ latitude, longitude }) => {
        this.setData({
          latitude,
          longitude,
          userLatitude: latitude,
          userLongitude: longitude,
          locationReady: true
        })
        this.updateSelectionMarker(latitude, longitude)
        this.showNearbySpots(latitude, longitude)
      },
      fail: () => {
        wx.showToast({ title: '定位失败，已使用默认位置', icon: 'none' })
      }
    })
  },
  updateSelectionMarker(lat, lng) {
    this.selectionMarker = {
      id: 'selection-marker',
      latitude: lat,
      longitude: lng,
      width: 42,
      height: 60,
      iconPath: FOCUS_ICON,
      anchor: {
        x: 0.5,
        y: 1
      },
      callout: {
        content: '点击查看附近景点',
        color: '#1f66ff',
        fontSize: 12,
        borderRadius: 16,
        padding: 6,
        display: 'BYCLICK',
        bgColor: '#ffffff'
      }
    }
    this.refreshMarkers()
    this.setData({
      pinLatitude: lat,
      pinLongitude: lng,
      circles: [
        {
          latitude: lat,
          longitude: lng,
          color: '#1f66ff55',
          fillColor: '#1f66ff33',
          radius: 20,
          strokeWidth: 4
        }
      ],
      showNearbyPanel: false
    })
  },
  async handleMarkerTap(e) {
    this.justTappedMarker = true
    if (this.markerTapTimer) clearTimeout(this.markerTapTimer)
    this.markerTapTimer = setTimeout(() => {
      this.justTappedMarker = false
    }, 300)
    const markerId = e.detail.markerId
    if (markerId === 'selection-marker') {
      if (!this.data.nearbyCandidates.length) {
        wx.showToast({ title: '附近暂无景点', icon: 'none' })
      } else {
        this.setData({ showNearbyPanel: true })
      }
      return
    }
    const spot =
      this.markerSpotMap[markerId] ||
      this.markerSpotMap[String(markerId)] ||
      this.markerSpotMap[Number(markerId)]
    if (!spot) return
    
    // 加载评论并计算评分
    const spotWithRating = await this.loadSpotRating(spot)
    
    if (this.data.currentSpot && this.data.currentSpot.id === markerId) {
      this.setData({
        showKeywords: !this.data.showKeywords,
        keywordCloud: spotWithRating.keywords || []
      })
    } else {
      this.setData({
        currentSpot: spotWithRating,
        showKeywords: false,
        keywordCloud: spotWithRating.keywords || []
      })
    }
    this.setData({ showNearbyPanel: false })
    this.updateSelectionMarker(spotWithRating.lat, spotWithRating.lng)
  },
  handleMapTap(e) {
    if (this.justTappedMarker) return
    const { latitude, longitude } = e.detail || {}
    this.setData({ currentSpot: null, showKeywords: false })
    if (typeof latitude === 'number' && typeof longitude === 'number') {
      this.updateSelectionMarker(latitude, longitude)
      this.showNearbySpots(latitude, longitude)
    }
  },
  handleRegionChange(e) {
    if (e.type === 'end' && e.causedBy === 'drag') {
      this.mapCtx.getCenterLocation({
        success: ({ latitude, longitude }) => {
          this.setData({ latitude, longitude })
        }
      })
    }
  },
  openSpotDetail() {
    if (!this.data.currentSpot) return
    wx.navigateTo({ url: `/pages/detail/detail?id=${this.data.currentSpot.id}` })
  },
  openKeywords() {
    this.setData({ showKeywords: !this.data.showKeywords })
  },
  // 跳转到地点对应的话题页
  goToTopic() {
    if (!this.data.currentSpot) return
    
    const spotName = this.data.currentSpot.name || '未知地点'
    const topicTitle = `#${spotName}`
    const topicDesc = `分享关于${spotName}的精彩内容`
    const topicHash = `#${spotName}`
    
    const query = `?title=${encodeURIComponent(topicTitle)}&desc=${encodeURIComponent(topicDesc)}&hash=${encodeURIComponent(topicHash)}`
    wx.navigateTo({ url: `/pages/community/topic/topic${query}` })
  },
  goSearch() {
    wx.navigateTo({ url: '/pages/search/search' })
  },
  goMark() {
    const lat = this.data.pinLatitude || this.data.latitude
    const lng = this.data.pinLongitude || this.data.longitude
    wx.navigateTo({
      url: `/pages/mark/mark?lat=${lat}&lng=${lng}`
    })
  },
  resetView() {
    if (this.data.locationReady && this.data.userLatitude && this.data.userLongitude) {
      this.setData({
        latitude: this.data.userLatitude,
        longitude: this.data.userLongitude
      })
      this.updateSelectionMarker(this.data.userLatitude, this.data.userLongitude)
      this.mapCtx.moveToLocation()
    }
    this.setData({ currentSpot: null, showKeywords: false, showNearbyPanel: false })
    if (this.data.userLatitude && this.data.userLongitude) {
      this.showNearbySpots(this.data.userLatitude, this.data.userLongitude)
    }
  },
  async showNearbySpots(lat, lng) {
    const spots = app.getScenicSpots()
    const nearby = spots
      .map(spot => ({
        ...spot,
        distance: this.calcDistance(lat, lng, spot.lat, spot.lng)
      }))
      .filter(item => item.distance <= 5000)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5)
    
    // 为每个附近景点加载评分
    const nearbyWithRatings = await Promise.all(
      nearby.map(async item => {
        const spotWithRating = await this.loadSpotRating(item)
        return {
          ...spotWithRating,
          distance: item.distance,
          distanceText: (item.distance / 1000).toFixed(2)
        }
      })
    )
    
    this.setData({ nearbyCandidates: nearbyWithRatings })
  },
  calcDistance(lat1, lon1, lat2, lon2) {
    const toRad = deg => (deg * Math.PI) / 180
    const R = 6378137
    const dLat = toRad(lat2 - lat1)
    const dLon = toRad(lon2 - lon1)
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    return Math.round(R * c)
  },
  goCandidateDetail(e) {
    const { id } = e.currentTarget.dataset
    if (id) {
      wx.navigateTo({ url: `/pages/detail/detail?id=${id}` })
    }
  },
  closeNearbyPanel() {
    this.setData({ showNearbyPanel: false })
  },
  // 加载景点评论并计算评分
  async loadSpotRating(spot) {
    try {
      // 从云数据库加载评论
      const comments = await dbUtils.comments.getBySpotId(spot.id)
      const allComments = comments.length > 0 ? comments : (spot.comments || [])
      
      // 计算平均评分
      const averageRating = this.calculateAverageRating(allComments)
      
      return {
        ...spot,
        rating: averageRating
      }
    } catch (err) {
      console.error('加载评分失败:', err)
      // 降级：使用本地评论计算评分
      const allComments = spot.comments || []
      const averageRating = this.calculateAverageRating(allComments)
      return {
        ...spot,
        rating: averageRating
      }
    }
  },
  // 计算平均评分
  calculateAverageRating(comments) {
    if (!comments || comments.length === 0) return 0
    const ratings = comments
      .map(comment => {
        let rating = comment.rating
        if (typeof rating === 'string') {
          rating = parseFloat(rating)
        }
        return Number(rating) || 0
      })
      .filter(rating => rating > 0)
    if (ratings.length === 0) return 0
    const sum = ratings.reduce((acc, rating) => acc + rating, 0)
    const average = sum / ratings.length
    // 保留一位小数
    return Math.round(average * 10) / 10
  }
})

