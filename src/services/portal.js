import { APP_CONFIG, isMockMode } from '../config/app'

function apiUrl(path) {
  const base = APP_CONFIG.apiBaseUrl || ''
  return `${base}${path}`
}

async function readJson(res) {
  try {
    return await res.json()
  } catch {
    return null
  }
}

async function request(path, { method = 'GET', body } = {}) {
  // Cache-buster for GETs: guarantees a fresh response even if a browser or
  // proxy ignores the no-store headers and reuses a cached (304/empty) body.
  const url = method === 'GET'
    ? `${apiUrl(path)}${path.includes('?') ? '&' : '?'}_t=${Date.now()}`
    : apiUrl(path)
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  const res = await fetch(url, {
    method,
    credentials: 'include',
    cache: 'no-store',
    headers: body && !isFormData ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  })
  const data = await readJson(res)
  if (res.ok && data?.ok) return data
  return {
    ok: false,
    reason: data?.reason || (res.status === 401 ? 'unauthorized' : res.status === 403 ? 'forbidden' : 'api_error'),
    message: data?.message || 'درخواست از سرور ناموفق بود.',
    status: res.status,
  }
}

export async function getPortalBootstrap() {
  if (isMockMode) return { ok: false, reason: 'mock_mode' }
  try {
    return await request('/api/portal/bootstrap')
  } catch {
    return { ok: false, reason: 'network_error', message: 'اتصال به سرور برقرار نشد.' }
  }
}

async function mutation(path, method, body) {
  if (isMockMode) return { ok: false, reason: 'mock_mode' }
  try {
    return await request(path, { method, body })
  } catch {
    return { ok: false, reason: 'network_error', message: 'اتصال به سرور برقرار نشد.' }
  }
}

export const portalApi = {
  updateProfile: (body) => mutation('/api/portal/profile', 'PATCH', body),
  updateSettings: (body) => mutation('/api/portal/settings', 'PATCH', body),
  deleteHomeworkFile: (id) => mutation(`/api/portal/homework-files/${encodeURIComponent(id)}`, 'DELETE'),
  chat: {
    overview: () => mutation('/api/portal/chat', 'GET'),
    messages: (username) => mutation(`/api/portal/chat/${encodeURIComponent(username)}/messages`, 'GET'),
    sendMessage: (username, payload) => mutation(`/api/portal/chat/${encodeURIComponent(username)}/messages`, 'POST', payload),
    markRead: (username, lastSeq) => mutation(`/api/portal/chat/${encodeURIComponent(username)}/read`, 'POST', { lastSeq }),
  },
  student: {
    submitHomework: (id, body) => mutation(`/api/portal/student/homework/${encodeURIComponent(id)}/submit`, 'POST', body),
    markMessageRead: (id) => mutation(`/api/portal/student/messages/${encodeURIComponent(id)}/read`, 'PATCH'),
    replyMessage: (id, body) => mutation(`/api/portal/student/messages/${encodeURIComponent(id)}/reply`, 'POST', body),
  },
  parent: {
    markMessageRead: (id) => mutation(`/api/portal/parent/messages/${encodeURIComponent(id)}/read`, 'PATCH'),
    replyMessage: (id, body) => mutation(`/api/portal/parent/messages/${encodeURIComponent(id)}/reply`, 'POST', body),
  },
  teacher: {
    attendance: (className, date) => {
      const params = new URLSearchParams()
      if (className) params.set('className', className)
      if (date) params.set('date', date)
      const qs = params.toString()
      return mutation(`/api/portal/teacher/attendance${qs ? `?${qs}` : ''}`, 'GET')
    },
    markAllPresent: (body) => mutation('/api/portal/teacher/attendance/all-present', 'POST', body),
    setAttendanceStatus: (id, body) => mutation(`/api/portal/teacher/attendance/${encodeURIComponent(id)}`, 'PATCH', body),
    saveAttendance: (body) => mutation('/api/portal/teacher/attendance', 'PUT', body),
    updateGrade: (id, body) => mutation(`/api/portal/teacher/grades/${encodeURIComponent(id)}`, 'PATCH', body),
    addGrade: (body) => mutation('/api/portal/teacher/grades', 'POST', body),
    addHomework: (body) => mutation('/api/portal/teacher/homework', 'POST', body),
    updateHomeworkStatus: (id, body) => mutation(`/api/portal/teacher/homework/${encodeURIComponent(id)}`, 'PATCH', body),
    deleteHomework: (id) => mutation(`/api/portal/teacher/homework/${encodeURIComponent(id)}`, 'DELETE'),
    homeworkSubmissions: (id) => mutation(`/api/portal/teacher/homework/${encodeURIComponent(id)}/submissions`, 'GET'),
    markMessageRead: (id) => mutation(`/api/portal/teacher/messages/${encodeURIComponent(id)}/read`, 'PATCH'),
    replyMessage: (id, body) => mutation(`/api/portal/teacher/messages/${encodeURIComponent(id)}/reply`, 'POST', body),
  },
  admin: {
    addStudent: (body) => mutation('/api/portal/admin/students', 'POST', body),
    updateStudent: (id, body) => mutation(`/api/portal/admin/students/${encodeURIComponent(id)}`, 'PATCH', body),
    deleteStudent: (id) => mutation(`/api/portal/admin/students/${encodeURIComponent(id)}`, 'DELETE'),
    addClass: (body) => mutation('/api/portal/admin/classes', 'POST', body),
    updateClass: (id, body) => mutation(`/api/portal/admin/classes/${encodeURIComponent(id)}`, 'PATCH', body),
    deleteClass: (id) => mutation(`/api/portal/admin/classes/${encodeURIComponent(id)}`, 'DELETE'),
    addAnnouncement: (body) => mutation('/api/portal/admin/announcements', 'POST', body),
    updateAnnouncement: (id, body) => mutation(`/api/portal/admin/announcements/${encodeURIComponent(id)}`, 'PATCH', body),
    deleteAnnouncement: (id) => mutation(`/api/portal/admin/announcements/${encodeURIComponent(id)}`, 'DELETE'),
    refreshReport: (id) => mutation(`/api/portal/admin/reports/${encodeURIComponent(id)}/refresh`, 'POST'),
    listUsers: () => request('/api/portal/admin/users'),
    createUser: (body) => mutation('/api/portal/admin/users', 'POST', body),
    updateUser: (id, body) => mutation(`/api/portal/admin/users/${encodeURIComponent(id)}`, 'PATCH', body),
    resetUserPassword: (id, body) => mutation(`/api/portal/admin/users/${encodeURIComponent(id)}/password`, 'POST', body),
    deleteUser: (id) => mutation(`/api/portal/admin/users/${encodeURIComponent(id)}`, 'DELETE'),
  },
  groupChat: {
    overview: () => mutation('/api/portal/group-chat', 'GET'),
    messages: (className) => mutation(`/api/portal/group-chat/${encodeURIComponent(className)}/messages`, 'GET'),
    sendMessage: (className, payload) =>
      mutation(`/api/portal/group-chat/${encodeURIComponent(className)}/messages`, 'POST', payload),
    markRead: (className, lastSeq) =>
      mutation(`/api/portal/group-chat/${encodeURIComponent(className)}/read`, 'POST', { lastSeq }),
  },
}