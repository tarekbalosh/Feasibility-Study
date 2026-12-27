import axios from 'axios';
import type { PlatformPermission, PlatformRole } from '@/config/platformPermissions';

export interface AdminMe {
  id: string;
  name: string;
  email: string | null;
  role: PlatformRole;
  permissions: PlatformPermission[];
  isOwner: boolean;
}

export interface PlatformAdminRecord {
  userId: string;
  name: string;
  email: string;
  userStatus: string;
  role: PlatformRole;
  permissions: PlatformPermission[];
  isActive: boolean;
  isOwner: boolean;
  addedBy: string | null;
  createdAt: string;
}

// Define standard axios for admin so we bypass the custom Bearer token logic
const adminApi = axios.create({
  baseURL: '/api/admin/proxy', // Points to the Next.js API proxy
});

export const getOverview = async () => {
  const { data } = await adminApi.get('/overview');
  return data;
};

export const getUsers = async (params: { page?: number; limit?: number; search?: string }) => {
  const { data } = await adminApi.get('/users', { params });
  return data;
};

export const getUserById = async (id: string) => {
  const { data } = await adminApi.get(`/users/${id}`);
  return data;
};

export const updateUserStatus = async (id: string, status: 'active' | 'suspended') => {
  const { data } = await adminApi.patch(`/users/${id}/status`, { status });
  return data;
};

export const getWorkspaces = async (params: { page?: number; limit?: number; search?: string }) => {
  const { data } = await adminApi.get('/workspaces', { params });
  return data;
};

export const getWorkspaceById = async (id: string) => {
  const { data } = await adminApi.get(`/workspaces/${id}`);
  return data;
};

export const getProjects = async (params: { page?: number; limit?: number }) => {
  const { data } = await adminApi.get('/projects', { params });
  return data;
};

export const getTools = async () => {
  const { data } = await adminApi.get('/tools');
  return data;
};

export const updateToolStatus = async (slug: string, isEnabled: boolean) => {
  const { data } = await adminApi.patch(`/tools/${slug}`, { isEnabled });
  return data;
};

export const getToolRuns = async (params: { page?: number; limit?: number; source?: string }) => {
  const { data } = await adminApi.get('/tool-runs', { params });
  return data;
};

export const getPayments = async (params: { page?: number; limit?: number }) => {
  const { data } = await adminApi.get('/payments', { params });
  return data;
};

export const getLimits = async (params: { page?: number; limit?: number }) => {
  const { data } = await adminApi.get('/limits', { params });
  return data;
};

export const updateUserLimit = async (userId: string, data: { generationsLimit?: number; generationsUsed?: number }) => {
  const { data: responseData } = await adminApi.patch(`/users/${userId}/limits`, data);
  return responseData;
};

export const getAuditLogs = async (params: { page?: number; limit?: number }) => {
  const { data } = await adminApi.get('/logs', { params });
  return data;
};

export const getFeedbacks = async (params: {
  page?: number;
  limit?: number;
  rating?: number | '';
  category?: string;
  status?: string;
  search?: string;
}) => {
  const { data } = await adminApi.get('/feedback', { params });
  return data;
};

export const updateFeedbackStatus = async (
  id: string,
  status: 'new' | 'reviewed' | 'planned' | 'resolved'
) => {
  const { data } = await adminApi.patch(`/feedback/${id}/status`, { status });
  return data;
};

export const deleteFeedback = async (id: string) => {
  const { data } = await adminApi.delete(`/feedback/${id}`);
  return data;
};

// ——————————————————————————————————————————————
// مسؤولو المنصة وصلاحياتهم (Platform Admins)
// ——————————————————————————————————————————————
export const getAdminMe = async (): Promise<{ success: boolean; data: AdminMe }> => {
  const { data } = await adminApi.get('/me');
  return data;
};

export const getPlatformAdmins = async (): Promise<{ success: boolean; data: PlatformAdminRecord[] }> => {
  const { data } = await adminApi.get('/admins');
  return data;
};

export const createPlatformAdmin = async (payload: {
  email: string;
  role: PlatformRole;
  permissions: PlatformPermission[];
}) => {
  const { data } = await adminApi.post('/admins', payload);
  return data;
};

export const updatePlatformAdmin = async (
  userId: string,
  payload: {
    role?: PlatformRole;
    permissions?: PlatformPermission[];
    isActive?: boolean;
  }
) => {
  const { data } = await adminApi.patch(`/admins/${userId}`, payload);
  return data;
};

export const deletePlatformAdmin = async (userId: string) => {
  const { data } = await adminApi.delete(`/admins/${userId}`);
  return data;
};
