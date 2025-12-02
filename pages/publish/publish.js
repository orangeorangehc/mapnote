/**
 * pages/publish/publish.js - 发布帖子页面
 * 
 * 功能说明：
 * 1. 发布社区帖子（文字+图片）
 * 2. 选择或输入话题标签
 * 3. 图片选择、预览、删除
 * 4. 话题标签自动补全
 * 5. 帖子保存到云数据库和本地存储
 */
const app = getApp()
const dbUtils = require('../../utils/db')

// 基础已有话题列表（默认话题）
const baseTopics = ['夜爬计划', '国潮CityWalk', '亲子自然营', '日落', '徒步', '晨雾', '光影', '打卡']

Page({
  data: {
    content: '',
    images: [],
    tags: [],
    existingTopics: baseTopics, // 动态话题列表
    tagInputs: [
      { isActive: false, value: '', focus: false, showSuggestions: false, suggestions: [] }
    ]
  },
  async onLoad(options) {
    wx.setNavigationBarTitle({ title: '发布帖子' })
    // 加载已标记的景点到已有话题列表
    await this.loadMarkedSpotsToTopics()
    
    // 如果从话题详情页跳转过来，自动添加话题标签
    if (options && options.topic) {
      const topicName = decodeURIComponent(options.topic)
      // 移除可能的 # 号前缀
      const cleanTopicName = topicName.replace(/^#/, '')
      if (cleanTopicName && !this.data.tags.includes(cleanTopicName)) {
        this.setData({
          tags: [cleanTopicName]
        })
      }
    }
    
    // 如果从景点详情页跳转过来，自动添加景点名称作为话题标签
    if (options && options.spot) {
      const spotName = decodeURIComponent(options.spot)
      if (spotName && !this.data.tags.includes(spotName)) {
        this.setData({
          tags: [spotName]
        })
      }
    }
  },
  async loadMarkedSpotsToTopics() {
    try {
      let markers = []
      // 从云数据库获取所有用户的标记
      if (dbUtils.isCloudAvailable()) {
        markers = await dbUtils.markers.getAllMarkers()
      }
      
      // 如果云数据库没有，从本地存储获取（降级方案）
      if (!markers || markers.length === 0) {
        const account = wx.getStorageSync('userAccount') || {}
        markers = account.markers || []
      }
      
      if (markers.length === 0) {
        // 如果没有标记，只使用基础话题
        this.setData({
          existingTopics: baseTopics
        })
        return
      }
      
      // 获取所有景点
      const allSpots = app.getScenicSpots()
      
      // 获取已标记景点的名称（去重）
      const markedSpotNames = markers
        .map(marker => {
          const spot = allSpots.find(s => s.id === marker.spotId)
          return spot ? spot.name : null
        })
        .filter(name => name !== null)
      
      // 去重并合并到已有话题列表
      const uniqueNames = [...new Set(markedSpotNames)]
      const allTopics = [...new Set([...baseTopics, ...uniqueNames])]
      
      this.setData({
        existingTopics: allTopics
      })
    } catch (err) {
      console.error('加载已标记景点失败:', err)
      // 降级：只使用基础话题
      this.setData({
        existingTopics: baseTopics
      })
    }
  },
  handleInput(e) {
    this.setData({ content: e.detail.value })
  },
  chooseImage() {
    const remaining = 3 - this.data.images.length
    if (remaining <= 0) {
      wx.showToast({ title: '最多只能上传3张照片', icon: 'none' })
      return
    }
    wx.chooseImage({
      count: remaining,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: ({ tempFilePaths }) => {
        this.setData({ 
          images: [...this.data.images, ...tempFilePaths].slice(0, 3) 
        })
      }
    })
  },
  removeImage(e) {
    const { index } = e.currentTarget.dataset
    const images = [...this.data.images]
    images.splice(index, 1)
    this.setData({ images })
  },
  activateTag(e) {
    const { index } = e.currentTarget.dataset
    const tagInputs = [...this.data.tagInputs]
    tagInputs[index] = {
      isActive: true,
      value: '',
      focus: true,
      showSuggestions: false,
      suggestions: []
    }
    this.setData({ tagInputs })
  },
  handleTagInput(e) {
    const { index } = e.currentTarget.dataset
    const value = e.detail.value
    const tagInputs = [...this.data.tagInputs]
    
    tagInputs[index].value = value
    
    // 根据输入内容过滤已有话题
    if (value.trim()) {
      const suggestions = this.data.existingTopics.filter(topic => 
        topic.toLowerCase().includes(value.toLowerCase()) && 
        !this.data.tags.includes(topic)
      )
      tagInputs[index].showSuggestions = suggestions.length > 0
      tagInputs[index].suggestions = suggestions
    } else {
      tagInputs[index].showSuggestions = false
      tagInputs[index].suggestions = []
    }
    
    this.setData({ tagInputs })
    
    // 动态调整输入框宽度
    this.adjustInputWidth(index, value)
  },
  adjustInputWidth(index, value) {
    // 计算文本宽度（每个字符约12rpx，加上padding 32rpx）
    const charWidth = 12
    const padding = 32
    const minWidth = 120
    const maxWidth = 300
    const calculatedWidth = Math.max(minWidth, Math.min(maxWidth, value.length * charWidth + padding))
    
    // 使用setTimeout确保DOM更新后再调整
    setTimeout(() => {
      const query = wx.createSelectorQuery().in(this)
      query.select(`.tag-input-field[data-index="${index}"]`).boundingClientRect((rect) => {
        if (rect) {
          // 这里可以通过设置style来调整宽度，但小程序中input的宽度调整有限
          // 主要依靠CSS的min-width和max-width来控制
        }
      }).exec()
    }, 0)
  },
  onTagFocus(e) {
    const { index } = e.currentTarget.dataset
    const tagInputs = [...this.data.tagInputs]
    const value = tagInputs[index].value
    
    if (value.trim()) {
      const suggestions = this.data.existingTopics.filter(topic => 
        topic.toLowerCase().includes(value.toLowerCase()) && 
        !this.data.tags.includes(topic)
      )
      tagInputs[index].showSuggestions = suggestions.length > 0
      tagInputs[index].suggestions = suggestions
    }
    
    this.setData({ tagInputs })
  },
  onTagBlur(e) {
    // 延迟隐藏下拉选项，以便点击选项
    setTimeout(() => {
      const { index } = e.currentTarget.dataset
      const tagInputs = [...this.data.tagInputs]
      tagInputs[index].showSuggestions = false
      this.setData({ tagInputs })
    }, 200)
  },
  selectSuggestion(e) {
    const { index, tag } = e.currentTarget.dataset
    const tagInputs = [...this.data.tagInputs]
    
    if (this.data.tags.includes(tag)) {
      wx.showToast({ title: '标签已存在', icon: 'none' })
      return
    }
    
    // 添加标签
    this.setData({
      tags: [...this.data.tags, tag]
    })
    
    // 重置当前输入框为占位符状态（始终保持只有1个输入框）
    tagInputs[0] = {
      isActive: false,
      value: '',
      focus: false,
      showSuggestions: false,
      suggestions: []
    }
    
    this.setData({ tagInputs: [tagInputs[0]] })
  },
  confirmTag(e) {
    const { index } = e.currentTarget.dataset
    const tagInputs = [...this.data.tagInputs]
    const tag = tagInputs[index].value.trim()
    
    if (!tag) {
      // 如果为空，重置为占位符
      tagInputs[0] = {
        isActive: false,
        value: '',
        focus: false,
        showSuggestions: false,
        suggestions: []
      }
      this.setData({ tagInputs: [tagInputs[0]] })
      return
    }
    
    if (this.data.tags.includes(tag)) {
      wx.showToast({ title: '标签已存在', icon: 'none' })
      return
    }
    
    // 添加标签
    this.setData({
      tags: [...this.data.tags, tag]
    })
    
    // 重置当前输入框为占位符状态（始终保持只有1个输入框）
    tagInputs[0] = {
      isActive: false,
      value: '',
      focus: false,
      showSuggestions: false,
      suggestions: []
    }
    
    this.setData({ tagInputs: [tagInputs[0]] })
  },
  removeTag(e) {
    const { index } = e.currentTarget.dataset
    const tags = [...this.data.tags]
    tags.splice(index, 1)
    this.setData({ tags })
  },
  async ensureCloudImages(paths) {
    if (!paths || !paths.length) return []
    if (!wx.cloud || typeof wx.cloud.uploadFile !== 'function') {
      return paths
    }
    const tasks = paths.map(async (p) => {
      if (!p || !p.startsWith('wxfile://')) return p
      try {
        const res = await wx.cloud.uploadFile({
          cloudPath: `post-images/${Date.now()}-${Math.random().toString(36).substr(2, 9)}.jpg`,
          filePath: p
        })
        return res.fileID || p
      } catch (err) {
        console.error('上传图片到云存储失败，使用本地路径回退:', err)
        return p
      }
    })
    return Promise.all(tasks)
  },
  async submit() {
    if (!this.data.content.trim()) {
      wx.showToast({ title: '请输入内容', icon: 'none' })
      return
    }
    
    const userSession = wx.getStorageSync('userSession')
    if (!userSession || !userSession.loggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    
    wx.showLoading({ title: '发布中...' })
    
    try {
      const profile = wx.getStorageSync('userProfile') || {}
      const cloudImages = await this.ensureCloudImages(this.data.images)
      
      // 先构造前端使用的本地帖子对象
      const now = new Date()
      const localId = `post-${now.getTime()}`
      const basePostData = {
        id: localId,
        author: profile.nickName || '匿名旅人',
        avatar: profile.avatarUrl || 'https://picsum.photos/seed/avatar/80/80',
        userPhone: userSession.phone || '',
        userId: userSession.phone || profile.nickName || '',
        content: this.data.content.trim(),
        images: cloudImages.length > 0 ? cloudImages : undefined,
        image: cloudImages.length > 0 ? cloudImages[0] : undefined,
        tags: this.data.tags,
        time: now.toISOString(),
        likes: 0,
        comments: 0,
        createdAt: now.toISOString()
      }

      let finalPostId = localId
      let finalPostData = { ...basePostData }

      // 优先写入云数据库
      if (dbUtils.isCloudAvailable()) {
        try {
          const cloudPost = {
            author: basePostData.author,
            avatar: basePostData.avatar,
            userPhone: basePostData.userPhone,
            userId: basePostData.userId,
            content: basePostData.content,
            images: basePostData.images,
            image: basePostData.image,
            tags: basePostData.tags,
            likes: 0,
            comments: 0,
            createdAt: now, // 交给服务器时间字段也会覆盖
            // 为兼容旧代码保留一个 time 字段
            time: now.toISOString()
          }
          const cloudId = await dbUtils.posts.add(cloudPost)
          if (cloudId) {
            finalPostId = cloudId
            finalPostData = {
              ...basePostData,
              id: cloudId
            }
          }
        } catch (cloudErr) {
          console.error('发布到云数据库失败，使用本地存储回退:', cloudErr)
        }
      }
      
      // 本地存储作为缓存和降级方案（依旧保留，方便离线/无云环境）
      const account = wx.getStorageSync('userAccount') || {}
      const posts = account.posts || []
      const storedPost = { ...finalPostData }
      posts.unshift(storedPost)
      wx.setStorageSync('userAccount', { ...account, posts })
      
      // 将帖子添加到每个话题对应的本地存储中（用于兼容旧版话题页面）
      const topicPosts = wx.getStorageSync('topicPosts') || {}
      this.data.tags.forEach(tag => {
        const key = tag
        if (!topicPosts[key]) {
          topicPosts[key] = []
        }
        topicPosts[key].unshift(storedPost)
      })
      wx.setStorageSync('topicPosts', topicPosts)
      
      wx.hideLoading()
      wx.showToast({ title: '发布成功' })
      setTimeout(() => {
        wx.navigateBack()
      }, 800)
    } catch (err) {
      console.error('发布失败:', err)
      wx.hideLoading()
      wx.showToast({ title: '发布失败，请重试', icon: 'none' })
    }
  }
})

