
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('mantiqueira', {
  appName: 'Mantiqueira Industrial',
  appVersion: '1.0.0',

  database: {
    getStatus: () => ipcRenderer.invoke('database:get-status'),
  },

  production: {
    save: (record) => ipcRenderer.invoke('production:save', record),
    list: (filters) => ipcRenderer.invoke('production:list', filters),
    delete: (productionId) => ipcRenderer.invoke('production:delete', productionId),
  },

  products: {
    list: () => ipcRenderer.invoke('products:list'),
    save: (product) => ipcRenderer.invoke('products:save', product),
    delete: (productId) => ipcRenderer.invoke('products:delete', productId),
  },

  stock: {
    list: () => ipcRenderer.invoke('stock:list'),
    move: (movement) => ipcRenderer.invoke('stock:move', movement),
    updateMaterial: (material) =>
      ipcRenderer.invoke('stock:update-material', material),
    createMaterial: (material) =>
      ipcRenderer.invoke('stock:create-material', material),
  },
})
