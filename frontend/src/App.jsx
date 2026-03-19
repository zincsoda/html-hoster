import React, { useEffect, useMemo, useState } from 'react'
import { Upload, FileCode, Link as LinkIcon, ExternalLink, Copy, CheckCircle2, RefreshCw, LogIn, LogOut } from 'lucide-react'
import { getS3Client, getIdentityIdFromToken, uploadHtmlFile, listUserFiles, createPresignedViewUrl } from './aws'

const AUTH_STORAGE_KEY = 'html_hoster_id_token'
const COGNITO_DOMAIN = import.meta.env.VITE_COGNITO_DOMAIN
const COGNITO_CLIENT_ID = import.meta.env.VITE_COGNITO_USER_POOL_CLIENT_ID

const formatSize = (bytes) => {
  if (!bytes && bytes !== 0) return '-'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

const formatDate = (d) => {
  if (!d) return '-'
  const dt = typeof d === 'string' ? new Date(d) : d
  return dt.toISOString().split('T')[0]
}

const decodeJwtPayload = (token) => {
  try {
    const payload = token.split('.')[1]
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(normalized))
  } catch {
    return null
  }
}

const isTokenExpired = (token) => {
  const payload = decodeJwtPayload(token)
  if (!payload?.exp) return true
  return payload.exp <= Math.floor(Date.now() / 1000)
}

export default function App() {
  const [authUser, setAuthUser] = useState(null)
  const [identityId, setIdentityId] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [files, setFiles] = useState([])
  const [loadingFiles, setLoadingFiles] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [sharedLinks, setSharedLinks] = useState({})
  const [copiedId, setCopiedId] = useState(null)
  const [s3Client, setS3Client] = useState(null)
  const [error, setError] = useState('')

  const redirectUri = useMemo(() => window.location.origin, [])

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const hashToken = hashParams.get('id_token')
    const storedToken = localStorage.getItem(AUTH_STORAGE_KEY)
    const token = hashToken || storedToken

    if (hashToken) {
      history.replaceState(null, '', window.location.pathname)
      localStorage.setItem(AUTH_STORAGE_KEY, hashToken)
    }

    if (!token || isTokenExpired(token)) {
      localStorage.removeItem(AUTH_STORAGE_KEY)
      setAuthUser(null)
      setAuthReady(true)
      return
    }

    const payload = decodeJwtPayload(token)
    setAuthUser({
      email: payload?.email || payload?.['cognito:username'] || 'unknown',
      idToken: token,
    })
    setAuthReady(true)
  }, [])

  useEffect(() => {
    if (!authUser?.idToken) return
    try {
      const client = getS3Client(authUser.idToken)
      setS3Client(client)
    } catch (e) {
      console.error(e)
      setError('Failed to initialise AWS client. Check your .env config.')
    }
  }, [authUser])

  useEffect(() => {
    const resolveIdentityId = async () => {
      if (!authUser?.idToken) return
      try {
        const resolvedIdentityId = await getIdentityIdFromToken(authUser.idToken)
        setIdentityId(resolvedIdentityId)
      } catch (e) {
        console.error(e)
        setError('Failed to resolve identity. Please sign in again.')
      }
    }
    resolveIdentityId()
  }, [authUser])

  const loadFiles = async () => {
    if (!s3Client || !identityId) return
    setLoadingFiles(true)
    setError('')
    try {
      const items = await listUserFiles({ s3: s3Client, userSub: identityId })
      setFiles(items.sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0)))
    } catch (e) {
      console.error(e)
      setError('Unable to list files from S3. Check IAM and bucket config.')
    } finally {
      setLoadingFiles(false)
    }
  }

  useEffect(() => {
    if (s3Client && identityId) {
      loadFiles()
    }
  }, [s3Client, identityId])

  const handleUploadChange = async (event) => {
    const file = event.target.files?.[0]
    if (!file || !s3Client || !identityId) return
    setUploading(true)
    setError('')
    try {
      await uploadHtmlFile({ s3: s3Client, file, userSub: identityId })
      await loadFiles()
    } catch (e) {
      console.error(e)
      setError('Upload failed. See console for details.')
    } finally {
      event.target.value = ''
      setUploading(false)
    }
  }

  const handleGenerateLink = async (file) => {
    if (!s3Client) return
    setError('')
    try {
      const key = file.key
      const url = await createPresignedViewUrl({ s3: s3Client, key })
      setSharedLinks((prev) => ({ ...prev, [key]: url }))
    } catch (e) {
      console.error(e)
      setError('Could not generate share link.')
    }
  }

  const handleCopy = (key, url) => {
    navigator.clipboard.writeText(url)
    setCopiedId(key)
    setTimeout(() => setCopiedId(null), 2000)
  }

  const handleSignIn = () => {
    if (!COGNITO_DOMAIN || !COGNITO_CLIENT_ID) {
      setError('Missing Cognito Hosted UI config. Check VITE_COGNITO_DOMAIN and client ID.')
      return
    }
    const authorizeUrl = `https://${COGNITO_DOMAIN}/oauth2/authorize?client_id=${encodeURIComponent(COGNITO_CLIENT_ID)}&response_type=token&scope=${encodeURIComponent('openid email profile')}&redirect_uri=${encodeURIComponent(redirectUri)}`
    window.location.assign(authorizeUrl)
  }

  const handleSignOut = () => {
    localStorage.removeItem(AUTH_STORAGE_KEY)
    setAuthUser(null)
    setIdentityId(null)
    setS3Client(null)
    setFiles([])

    if (!COGNITO_DOMAIN || !COGNITO_CLIENT_ID) return
    const logoutUrl = `https://${COGNITO_DOMAIN}/logout?client_id=${encodeURIComponent(COGNITO_CLIENT_ID)}&logout_uri=${encodeURIComponent(redirectUri)}`
    window.location.assign(logoutUrl)
  }

  if (!authReady) {
    return <div className="min-h-screen flex items-center justify-center text-slate-600">Loading session...</div>
  }

  if (!authUser) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-sm p-6 space-y-4">
          <h1 className="text-xl font-semibold text-slate-900">HTML Hoster</h1>
          <p className="text-sm text-slate-600">
            Sign in with Cognito to upload and share HTML files from your private S3 space.
          </p>
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
          <button
            onClick={handleSignIn}
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm px-4 py-2 rounded-lg"
          >
            <LogIn size={16} />
            Sign in
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">HTML Hoster</h1>
            <p className="text-sm text-slate-500">Upload, manage, and share HTML snapshots.</p>
          </div>
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <span className="hidden sm:inline">Signed in as</span>
            <span className="font-medium">{authUser.email}</span>
            <button
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <LogOut size={14} />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="max-w-5xl mx-auto px-6 py-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-slate-900">My HTML files</h2>
              <p className="text-sm text-slate-500">
                Files are stored privately in S3 under your user ID. Share links are time-limited pre-signed URLs.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={loadFiles}
                disabled={loadingFiles}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw size={16} className={loadingFiles ? 'animate-spin' : ''} />
                <span>{loadingFiles ? 'Refreshing...' : 'Refresh'}</span>
              </button>

              <label className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm px-4 py-2 rounded-lg cursor-pointer disabled:opacity-50">
                <Upload size={16} />
                <span>{uploading ? 'Uploading...' : 'Upload HTML'}</span>
                <input
                  type="file"
                  accept=".html,text/html"
                  className="hidden"
                  onChange={handleUploadChange}
                  disabled={uploading}
                />
              </label>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">File</th>
                  <th className="px-4 py-3 font-medium">Size</th>
                  <th className="px-4 py-3 font-medium">Uploaded</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {files.map((file) => {
                  const key = file.key
                  const shareUrl = sharedLinks[key]
                  return (
                    <tr key={key} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="p-2 rounded-lg bg-orange-100 text-orange-600">
                            <FileCode size={18} />
                          </div>
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-900">{file.name}</span>
                            <span className="text-xs text-slate-500 break-all">{key}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{formatSize(file.size)}</td>
                      <td className="px-4 py-3 text-slate-600">{formatDate(file.lastModified)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          {shareUrl ? (
                            <div className="flex items-center gap-2 max-w-xs">
                              <a
                                href={shareUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-md border border-green-200 bg-green-50 text-green-700 hover:bg-green-100"
                              >
                                <ExternalLink size={14} />
                                Open
                              </a>
                              <button
                                onClick={() => handleCopy(key, shareUrl)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50"
                              >
                                {copiedId === key ? <CheckCircle2 size={14} /> : <Copy size={14} />}
                                {copiedId === key ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => handleGenerateLink(file)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-md border border-blue-200 text-blue-700 hover:bg-blue-50"
                            >
                              <LinkIcon size={14} />
                              Share
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}

                {!files.length && !loadingFiles && (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-slate-500 text-sm">
                      No HTML files yet. Use the <span className="font-medium">Upload HTML</span> button to add one.
                    </td>
                  </tr>
                )}

                {loadingFiles && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500 text-sm">
                      Loading files...
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  )
}

