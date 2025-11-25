Component({
  data: {
    selected: 0,
    color: '#9ea3ae',
    selectedColor: '#1f66ff',
    list: [
      {
        pagePath: '/pages/home/home',
        text: '首页'
      },
      {
        pagePath: '/pages/favorites/favorites',
        text: '收藏'
      },
      {
        pagePath: '/pages/community/community',
        text: '社区'
      },
      {
        pagePath: '/pages/profile/profile',
        text: '我的'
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

