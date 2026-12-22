import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as projectApi from '@client/src/delivery/legacy/api/project';

import type { ArchivePickerItem } from '@shared/delivery-source/archive-options';
import type {
  Customer,
  Grid,
  ProjectListParams,
  ProjectStatus,
  SaveProjectRequest,
} from '@shared/delivery-source/api.interface';

export const useProjectsQuery = (params: ProjectListParams) =>
  useQuery({
    queryKey: ['projects', params],
    queryFn: () => projectApi.listProjects(params),
  });

export const useProjectQuery = (id: string) =>
  useQuery({
    queryKey: ['project', id],
    queryFn: () => projectApi.getProject(id),
    enabled: Boolean(id),
  });

export const useProjectContractsQuery = (id: string) =>
  useQuery({
    queryKey: ['project', id, 'contracts'],
    queryFn: () => projectApi.listProjectContracts(id),
    enabled: Boolean(id),
  });

export const useProjectDevicesQuery = (id: string) =>
  useQuery({
    queryKey: ['project', id, 'devices'],
    queryFn: () => projectApi.listProjectDevices(id),
    enabled: Boolean(id),
  });

export const useProjectTicketsQuery = (id: string) =>
  useQuery({
    queryKey: ['project', id, 'tickets'],
    queryFn: () => projectApi.listProjectTickets(id),
    enabled: Boolean(id),
  });

export interface ProjectFormOptions {
  customers: Customer[];
  contacts: ArchivePickerItem[];
  grids: Grid[];
}

export const useProjectOptionsQuery = () =>
  useQuery<ProjectFormOptions>({
    queryKey: ['project-form-options'],
    queryFn: async (): Promise<ProjectFormOptions> => {
      const [customers, contacts, grids] = await Promise.all([
        projectApi.listCustomerOptions(),
        projectApi.listContactOptions(),
        projectApi.listGridOptions(),
      ]);
      return { customers, contacts, grids };
    },
    staleTime: 60_000,
  });

export const useCreateProjectMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SaveProjectRequest) => projectApi.createProject(body),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
  });
};

export const useUpdateProjectMutation = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<SaveProjectRequest>) =>
      projectApi.updateProject(id, body),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['project', id] });
    },
  });
};

export const useDeleteProjectMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => projectApi.deleteProject(id),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
  });
};

export interface ChangeProjectStatusPayload {
  id: string;
  status: ProjectStatus;
}

export const useChangeProjectStatusMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ChangeProjectStatusPayload) =>
      projectApi.changeProjectStatus(payload.id, payload.status),
    retry: false,
    onSuccess: (_project, payload) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['project', payload.id] });
    },
  });
};
