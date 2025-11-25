const app = getApp()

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
    const spots = app.getScenicSpots()
    const markers = spots.map((spot, index) => ({
      id: spot.id,
      latitude: spot.lat,
      longitude: spot.lng,
      title: spot.name,
      width: 32,
      height: 32,
      callout: {
        content: `${index + 1}. ${spot.name}`,
        color: '#1f66ff',
        fontSize: 12,
        borderRadius: 16,
        padding: 6,
        display: 'BYCLICK',
        bgColor: '#ffffff'
      }
    }))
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
      width: 28,
      height: 28,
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
  handleMarkerTap(e) {
    const markerId = e.detail.markerId
    if (markerId === 'selection-marker') {
      if (!this.data.nearbyCandidates.length) {
        wx.showToast({ title: '附近暂无景点', icon: 'none' })
      } else {
        this.setData({ showNearbyPanel: true })
      }
      return
    }
    const spots = app.getScenicSpots()
    const spot = spots.find(item => item.id === markerId)
    if (!spot) return
    if (this.data.currentSpot && this.data.currentSpot.id === markerId) {
      this.setData({
        showKeywords: !this.data.showKeywords,
        keywordCloud: spot.keywords || []
      })
    } else {
      this.setData({
        currentSpot: spot,
        showKeywords: false,
        keywordCloud: spot.keywords || []
      })
    }
    this.setData({ showNearbyPanel: false })
    this.updateSelectionMarker(spot.lat, spot.lng)
  },
  handleMapTap(e) {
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
  showNearbySpots(lat, lng) {
    const spots = app.getScenicSpots()
    const nearby = spots
      .map(spot => ({
        ...spot,
        distance: this.calcDistance(lat, lng, spot.lat, spot.lng)
      }))
      .filter(item => item.distance <= 5000)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5)
      .map(item => ({
        ...item,
        distance: item.distance,
        distanceText: (item.distance / 1000).toFixed(2)
      }))
    this.setData({ nearbyCandidates: nearby })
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
  }
})

