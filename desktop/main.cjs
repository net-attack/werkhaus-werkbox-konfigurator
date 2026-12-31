// SPDX-License-Identifier: GPL-3.0-only
const {app, BrowserWindow, shell, session} = require('electron')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const entry = path.join(__dirname, 'index.html')
const entryURL = pathToFileURL(entry).href

app.setName('WERKBOX Planer')
app.whenReady().then(() => {
  // User photos and plans stay local. Only explicit shop links open a browser.
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  function open() {
    const window = new BrowserWindow({width:1400, height:950, minWidth:390, minHeight:600,
      backgroundColor:'#f7f5ef', autoHideMenuBar:true,
      webPreferences:{nodeIntegration:false, contextIsolation:true, sandbox:true, webSecurity:true}})
    window.webContents.setWindowOpenHandler(({url}) => {
      if (/^https:\/\//.test(url)) shell.openExternal(url)
      return {action:'deny'}
    })
    window.webContents.on('will-navigate', (event, url) => {
      if (url !== entryURL) event.preventDefault()
    })
    window.loadFile(entry)
  }
  open()
  app.on('activate', () => {if (!BrowserWindow.getAllWindows().length) open()})
})
app.on('window-all-closed', () => {if (process.platform !== 'darwin') app.quit()})
