const fs = require('fs');
const path = require('path');
const {
  BlobServiceClient,
  ContainerClient,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
  BlobSASPermissions
} = require('@azure/storage-blob');

/**
 * Microsoft Azure Blob Storage Service (Official @azure/storage-blob SDK)
 * - Supports AZURE_STORAGE_CONNECTION_STRING (recommended for Azure App Service)
 * - Supports AZURE_STORAGE_ACCOUNT + AZURE_STORAGE_SAS_TOKEN
 * - Supports Private containers with dynamic Read-only SAS URL signing (no secrets stored in DB)
 * - Automatic local fallback for offline development
 */
class AzureBlobStorageService {
  constructor() {
    this.connectionString = (process.env.AZURE_STORAGE_CONNECTION_STRING || '').trim();
    this.containerName = (process.env.AZURE_STORAGE_CONTAINER_NAME || 'scml-safety-inspections').trim();
    this.sasToken = (process.env.AZURE_STORAGE_SAS_TOKEN || '').trim();
    this.publicAccess = process.env.AZURE_STORAGE_PUBLIC_ACCESS === 'true';

    this.accountName = (process.env.AZURE_STORAGE_ACCOUNT || this._parseConnStrPart('AccountName')).trim();
    this.accountKey = this._parseConnStrPart('AccountKey').trim();
    this.endpointSuffix = (this._parseConnStrPart('EndpointSuffix') || 'core.windows.net').trim();

    this.containerClient = null;
    this.sharedKeyCredential = null;
    this.containerReady = false;

    this._initClient();
  }

  _parseConnStrPart(key) {
    if (!this.connectionString) return '';
    const regex = new RegExp(`${key}=([^;]+)`, 'i');
    const match = this.connectionString.match(regex);
    return match ? match[1] : '';
  }

  _initClient() {
    try {
      if (this.connectionString) {
        const blobServiceClient = BlobServiceClient.fromConnectionString(this.connectionString);
        this.containerClient = blobServiceClient.getContainerClient(this.containerName);
        if (this.accountName && this.accountKey) {
          this.sharedKeyCredential = new StorageSharedKeyCredential(this.accountName, this.accountKey);
        }
        this.isLiveConfigured = true;
        return;
      }

      if (this.accountName && this.sasToken) {
        const cleanSas = this.sasToken.startsWith('?') ? this.sasToken.slice(1) : this.sasToken;
        const containerUrl = `https://${this.accountName}.blob.${this.endpointSuffix}/${this.containerName}?${cleanSas}`;
        this.containerClient = new ContainerClient(containerUrl);
        this.isLiveConfigured = true;
        return;
      }

      this.isLiveConfigured = false;
    } catch (err) {
      console.error('❌ Failed to initialize Azure Blob Storage client:', err.message);
      this.isLiveConfigured = false;
    }
  }

  async _ensureContainer() {
    if (!this.containerClient || this.containerReady) return;
    if (this.connectionString) {
      const options = this.publicAccess ? { access: 'blob' } : undefined;
      await this.containerClient.createIfNotExists(options);
    }
    this.containerReady = true;
  }

  getStatus() {
    return {
      service: 'Microsoft Azure Blob Storage',
      sdk: '@azure/storage-blob',
      isLiveConfigured: this.isLiveConfigured,
      containerName: this.containerName,
      accountName: this.accountName || 'scmlsafety (Local Emulation)',
      accessMode: this.publicAccess ? 'Public Blob' : 'Private (SAS Signed)',
      mode: this.isLiveConfigured ? 'Azure Cloud Live' : 'Azure Storage Local Emulation',
      endpoint: this.isLiveConfigured && this.accountName
        ? `https://${this.accountName}.blob.${this.endpointSuffix}/${this.containerName}`
        : `/uploads/${this.containerName}`
    };
  }

  /**
   * Generate a short-lived Read-only SAS URL when serving private Azure blobs.
   * Canonical URLs without SAS tokens are stored in Azure SQL Database.
   */
  signBlobUrl(url) {
    if (!url || typeof url !== 'string') return url;
    if (!this.isLiveConfigured || this.publicAccess) return url;
    if (!url.startsWith('http://') && !url.startsWith('https://')) return url;

    const basePrefix = `https://${this.accountName}.blob.${this.endpointSuffix}/${this.containerName}/`;
    if (!url.startsWith(basePrefix)) return url;

    const cleanUrl = url.split('?')[0];
    const blobName = decodeURIComponent(cleanUrl.slice(basePrefix.length));

    if (this.sharedKeyCredential) {
      const expiresOn = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2 hours
      const sas = generateBlobSASQueryParameters(
        {
          containerName: this.containerName,
          blobName,
          permissions: BlobSASPermissions.parse('r'),
          startsOn: new Date(Date.now() - 5 * 60 * 1000),
          expiresOn
        },
        this.sharedKeyCredential
      ).toString();
      return `${cleanUrl}?${sas}`;
    }

    if (this.sasToken) {
      const cleanSas = this.sasToken.startsWith('?') ? this.sasToken.slice(1) : this.sasToken;
      return `${cleanUrl}?${cleanSas}`;
    }

    return url;
  }

  /**
   * Remove query string (SAS signature) from an Azure Blob or local upload URL
   * so only canonical URLs are persisted in the database.
   */
  stripBlobSasUrl(url) {
    if (!url || typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!trimmed) return '';
    if (this.isLiveConfigured && this.accountName) {
      const basePrefix = `https://${this.accountName}.blob.${this.endpointSuffix}/${this.containerName}/`;
      if (trimmed.startsWith(basePrefix)) {
        return trimmed.split('?')[0];
      }
    }
    if (trimmed.startsWith('/uploads/')) {
      return trimmed.split('?')[0];
    }
    return trimmed;
  }

  signPhotoUrls(urls) {
    if (!Array.isArray(urls)) return [];
    return urls.filter(Boolean).map((u) => this.signBlobUrl(u));
  }

  /**
   * Sign photo URLs on equipment records before returning to frontend.
   */
  signEquipmentPhotos(record) {
    if (!record || typeof record !== 'object') return record;
    const copy = { ...record };
    copy.photos = this.signPhotoUrls(copy.photos);
    return copy;
  }

  /**
   * Sign photo URL arrays on inspection records before returning to frontend.
   */
  signInspectionPhotos(record) {
    if (!record || typeof record !== 'object') return record;
    const copy = { ...record };
    if (Array.isArray(copy.photosBefore)) {
      copy.photosBefore = this.signPhotoUrls(copy.photosBefore);
    }
    if (Array.isArray(copy.photosAfter)) {
      copy.photosAfter = this.signPhotoUrls(copy.photosAfter);
    }
    if (Array.isArray(copy.checklist)) {
      copy.checklist = copy.checklist.map((entry) => {
        if (!entry || typeof entry !== 'object') return entry;
        const plain = typeof entry.toObject === 'function' ? entry.toObject() : entry;
        if (Array.isArray(plain.photos) && plain.photos.length > 0) {
          return { ...plain, photos: this.signPhotoUrls(plain.photos) };
        }
        return plain;
      });
    }
    if (copy.equipment && typeof copy.equipment === 'object') {
      copy.equipment = this.signEquipmentPhotos(copy.equipment);
    }
    return copy;
  }

  /**
   * Upload file buffer/path to Microsoft Azure Blob Storage.
   */
  async uploadFile(file, meta = {}) {
    const month = meta.month || new Date().toISOString().slice(0, 7);
    const dept = (meta.department || 'general').replace(/[^a-zA-Z0-9_-]/g, '');
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const blobName = `${month}/${dept}/${unique}${ext}`;

    // 1. Live Microsoft Azure Blob Storage upload
    if (this.isLiveConfigured && this.containerClient) {
      try {
        await this._ensureContainer();
        const blockBlobClient = this.containerClient.getBlockBlobClient(blobName);
        const buffer = file.buffer || fs.readFileSync(file.path);

        await blockBlobClient.uploadData(buffer, {
          blobHTTPHeaders: {
            blobContentType: file.mimetype || 'application/octet-stream',
            blobCacheControl: 'public, max-age=31536000'
          },
          metadata: {
            department: dept,
            month,
            entityId: String(meta.entityId || '')
          }
        });

        // Remove temp disk file if multer used diskStorage
        if (file.path && fs.existsSync(file.path)) {
          fs.unlink(file.path, () => {});
        }

        const canonicalUrl = `https://${this.accountName}.blob.${this.endpointSuffix}/${this.containerName}/${blobName}`;

        this._logAzureUpload({
          blobName,
          containerName: this.containerName,
          blobUrl: canonicalUrl,
          contentType: file.mimetype || 'application/octet-stream',
          sizeBytes: buffer.length,
          uploadedBy: meta.uploader || 'system',
          relatedEntityId: meta.entityId || ''
        });

        return {
          url: canonicalUrl,
          signedUrl: this.signBlobUrl(canonicalUrl),
          blobName,
          container: this.containerName,
          isAzureLive: true
        };
      } catch (err) {
        const allowFallback = process.env.NODE_ENV !== 'production' || process.env.ALLOW_LOCAL_STORAGE_FALLBACK === 'true';
        if (!allowFallback) {
          throw new Error(`Azure Blob Storage upload failed: ${err.message}`);
        }
        console.warn('⚠️ Azure Blob live upload failed, falling back to local storage:', err.message);
      }
    }

    // 2. Local fallback storage (development / emulator mode)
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
      fs.unlink(file.path, () => {});
    }

    const localUrl = `/uploads/${month}/${dept}/${localFileName}`;
    this._logAzureUpload({
      blobName,
      containerName: this.containerName,
      blobUrl: localUrl,
      contentType: file.mimetype || 'application/octet-stream',
      sizeBytes: file.size || (file.buffer ? file.buffer.length : 0),
      uploadedBy: meta.uploader || 'system',
      relatedEntityId: meta.entityId || ''
    });

    return {
      url: localUrl,
      signedUrl: localUrl,
      blobName,
      container: this.containerName,
      isAzureLive: false,
      storageType: 'Azure Storage Local Emulation'
    };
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
