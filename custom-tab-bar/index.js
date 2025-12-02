/**
 * custom-tab-bar/index.js - 自定义底部导航栏组件
 * 
 * 功能说明：
 * 1. 自定义底部TabBar样式和交互
 * 2. 管理三个主要页面的切换（首页、旅人圈、我的）
 * 3. 更新选中状态
 */
Component({
  data: {
    selected: 0,
    color: '#9ea3ae',
    selectedColor: '#1f66ff',
      list: [
      {
        pagePath: '/pages/home/home',
        text: '首页',
        icon: '🏠'
      },
      {
        pagePath: '/pages/community/community',
        text: '旅人圈',
        icon: '👥'
      },
      {
        pagePath: '/pages/profile/profile',
        text: '我的',
        icon: '👤'
      }
    ]
  },
  methods: {
    switchTab(e) {
      const { path, index } = e.currentTarget.dataset
      wx.switchTab({ url: path })
      this.setData({ selected: index })
    },
    updateSelected(index) {
      this.setData({ selected: index })
    }
  }
})

