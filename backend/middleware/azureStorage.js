const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

/**
 * Microsoft Azure Blob Storage Integration Module
 * Supports direct Azure Blob REST API upload via SAS Token or Connection String
 * with automatic fallback to local Azure emulation storage for offline/development environments.
 */
class AzureBlobStorageService {
  constructor() {
    this.connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING || '';
    this.containerName = process.env.AZURE_STORAGE_CONTAINER_NAME || 'scml-safety-inspections';
    this.accountName = process.env.AZURE_STORAGE_ACCOUNT || this._parseAccountFromConnStr();
    this.sasToken = process.env.AZURE_STORAGE_SAS_TOKEN || '';
    this.isLiveConfigured = Boolean(this.connectionString || (this.accountName && this.sasToken));
  }

  _parseAccountFromConnStr() {
    if (!this.connectionString) return '';
    const match = this.connectionString.match(/AccountName=([^;]+)/i);
    return match ? match[1] : '';
  }

  getStatus() {
    return {
      service: 'Microsoft Azure Blob Storage',
      isLiveConfigured: this.isLiveConfigured,
      containerName: this.containerName,
      accountName: this.accountName || 'scmlsafety (Local Emulation)',
      mode: this.isLiveConfigured ? 'Azure Cloud Live' : 'Azure Storage Local Emulation',
      endpoint: this.accountName
        ? `https://${this.accountName}.blob.core.windows.net/${this.containerName}`
        : `/uploads/${this.containerName}`
    };
  }

  /**
   * Upload file to Microsoft Azure Blob Storage
   * @param {Object} file - Multer file object
   * @param {Object} meta - { department, month, uploader, entityId }
   * @returns {Promise<Object>} { url, blobName, container, isAzureLive }
   */
  async uploadFile(file, meta = {}) {
    const month = meta.month || new Date().toISOString().slice(0, 7);
    const dept = meta.department || 'general';
    const ext = path.extname(file.originalname).toLowerCase();
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const blobName = `${month}/${dept}/${unique}${ext}`;

    // 1. If live Azure credentials exist, upload via Azure Blob REST API
    if (this.isLiveConfigured && this.accountName && this.sasToken) {
      try {
        const cleanSas = this.sasToken.startsWith('?') ? this.sasToken.slice(1) : this.sasToken;
        const uploadUrl = `https://${this.accountName}.blob.core.windows.net/${this.containerName}/${blobName}?${cleanSas}`;
        const buffer = file.buffer || fs.readFileSync(file.path);

        await this._putBlobToAzure(uploadUrl, buffer, file.mimetype);

        const publicBlobUrl = `https://${this.accountName}.blob.core.windows.net/${this.containerName}/${blobName}`;
        this._logAzureUpload({
          blobName,
          containerName: this.containerName,
          blobUrl: publicBlobUrl,
          contentType: file.mimetype,
          sizeBytes: buffer.length,
          uploadedBy: meta.uploader || 'system',
          relatedEntityId: meta.entityId
        });

        return {
          url: publicBlobUrl,
          blobName,
          container: this.containerName,
          isAzureLive: true
        };
      } catch (err) {
        console.warn('⚠️ Azure Blob live upload failed, falling back to local storage:', err.message);
      }
    }

    // 2. Local fallback storage (keeps local file with Azure relative URL)
    const localDir = path.join(__dirname, '../uploads', month, dept);
    if (!fs.existsSync(localDir)) {
      fs.mkdirSync(localDir, { recursive: true });
    }
    const localFileName = `${unique}${ext}`;
    const destinationPath = path.join(localDir, localFileName);

    if (file.buffer) {
      fs.writeFileSync(destinationPath, file.buffer);
    } else if (file.path && file.path !== destinationPath) {
      fs.copyFileSync(file.path, destinationPath);
    }

    const localUrl = `/uploads/${month}/${dept}/${localFileName}`;
    this._logAzureUpload({
      blobName,
      containerName: this.containerName,
      blobUrl: localUrl,
      contentType: file.mimetype,
      sizeBytes: file.size || (file.buffer ? file.buffer.length : 0),
      uploadedBy: meta.uploader || 'system',
      relatedEntityId: meta.entityId
    });

    return {
      url: localUrl,
      blobName,
      container: this.containerName,
      isAzureLive: false,
      storageType: 'Azure Storage Emulator'
    };
  }

  _putBlobToAzure(uploadUrl, buffer, contentType) {
    return new Promise((resolve, reject) => {
      const parsed = new URL(uploadUrl);
      const req = https.request(
        {
          hostname: parsed.hostname,
          path: parsed.pathname + parsed.search,
          method: 'PUT',
          headers: {
            'x-ms-blob-type': 'BlockBlob',
            'Content-Type': contentType || 'application/octet-stream',
            'Content-Length': buffer.length
          }
        },
        (res) => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(res);
          } else {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => reject(new Error(`Azure Blob PUT failed with code ${res.statusCode}: ${data}`)));
          }
        }
      );
      req.on('error', reject);
      req.write(buffer);
      req.end();
    });
  }

  _logAzureUpload(record) {
    try {
      const DB = require('../database');
      if (DB.AzureBlobLog) {
        DB.AzureBlobLog.create(record).catch(() => {});
      }
    } catch {}
  }
}

const azureStorage = new AzureBlobStorageService();

module.exports = azureStorage;
