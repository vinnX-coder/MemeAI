const fs = require('node:fs');
const path = require('node:path');

const updateConfigPath = path.join(__dirname, 'electron', 'update-config.json');
const updateConfig = JSON.parse(fs.readFileSync(updateConfigPath, 'utf8'));

if (updateConfig.provider !== 'github' || !updateConfig.owner || !updateConfig.repo) {
  throw new Error('MemeAI GitHub update feed is not configured. Check electron/update-config.json.');
}

module.exports = {
  appId: 'com.memeai.desktop',
  productName: 'MemeAI',
  directories: { output: 'release' },
  files: ['dist/**/*', 'electron/**/*', 'package.json'],
  win: {
    target: ['nsis']
  },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true
  },
  publish: [{
    provider: 'github',
    owner: updateConfig.owner,
    repo: updateConfig.repo,
    releaseType: 'release'
  }]
};
