import {
  EventBrokerAllOperationsApiResponse,
  EventBrokerOperationApiResponse,
  EventBrokerOperationDetail,
  EventBrokerServiceDetail,
  ProgressLog,
} from '../../src/types/broker'
import {EventBrokerServiceVersion} from '../../src/types/broker-version'
import {Datacenter} from '../../src/types/datacenter'
import {ServiceClass} from '../../src/types/service-class'

export function setEnvVariables(): void {
  process.env.SC_ACCESS_TOKEN = 'TEST'
}

export function setStdoutIsTTY(isTTY: boolean): void {
  Object.defineProperty(process.stdout, 'isTTY', {configurable: true, value: isTTY})
}

export function restoreStdoutIsTTY(descriptor: PropertyDescriptor | undefined): void {
  if (descriptor) Object.defineProperty(process.stdout, 'isTTY', descriptor)
  else delete (process.stdout as {isTTY?: boolean}).isTTY
}

export function anEnv(name: string, isDefault: boolean, isProd: boolean) {
  return {
    bgColor: '#DA162D',
    createdBy: 'someuser',
    createdTime: '2024-09-05T19:54:42.766',
    description: `This is a description for the the environment ${name}`,
    fgColor: '#FFFFFF',
    icon: 'ROCKET_LAUNCH',
    id: `id${name}`,
    isDefault,
    isProduction: isProd,
    name,
    updatedBy: 'someuser',
    updatedTime: '2024-09-05T19:54:42.766',
  }
}

export function aUser(firstName: string, lastName: string) {
  return {
    email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
    firstName,
    groups: [],
    id: `id${firstName}${lastName}`,
    lastName,
    organizationId: 'some-org-id',
    roles: ['org-admin'],
    state: 'ACTIVE',
    type: 'user',
  }
}

export function aBroker(brokerId: string, brokerName: string): EventBrokerServiceDetail {
  return {
    adminState: 'START',
    createdTime: '2025-08-20T18:15:47Z',
    creationState: 'COMPLETED',
    datacenterId: 'eks-ca-central-1a',
    environmentId: 'some-env-id',
    eventBrokerServiceVersion: '10.25.0.61-7',
    id: brokerId,
    infrastructureId: 'some-infrastructure-id',
    locked: false,
    msgVpnName: `msgvpn-${brokerId}`,
    name: brokerName,
    ownedBy: 'some-user',
    serviceClassId: 'DEVELOPER',
    type: 'service',
  }
}

export function aServiceClass(id: string, name: string, connections: number, spoolGb: number): ServiceClass {
  return {
    brokerScalingTier: '1K',
    highAvailabilityCapable: id.endsWith('HIGHAVAILABILITY'),
    id,
    maxNumberVpns: 1,
    name,
    type: 'serviceClass',
    vpnConnections: connections,
    vpnMaxSpoolSize: spoolGb,
  }
}

export function aDatacenter(id: string, name: string, provider: string, datacenterType: string): Datacenter {
  return {
    available: true,
    datacenterType,
    id,
    name,
    operState: 'up',
    provider,
    regionId: `region-${id}`,
    supportedServiceClasses: ['DEVELOPER', 'ENTERPRISE_250_HIGHAVAILABILITY'],
    type: 'datacenter',
    visible: true,
  }
}

export function aBrokerVersion(
  version: string,
  releaseChannel: string,
  recommended: boolean,
): EventBrokerServiceVersion {
  return {
    containerImageTag: `soltr-${version}`,
    endOfFullSupport: '2027-01-01T00:00:00Z',
    id: `id${version}`,
    minimumK8sVersion: '1.28',
    recommended,
    releaseChannel,
    releaseDate: '2025-01-01T00:00:00Z',
    type: 'eventBrokerServiceVersion',
    version,
  }
}

export function createTestOperationResponse(
  brokerId: string,
  numSteps: number,
  operationId: string,
  status: string,
): EventBrokerOperationApiResponse {
  const opsResp: EventBrokerOperationApiResponse = {
    data: createTestOperationData(brokerId, numSteps, operationId, status),
  }
  return opsResp
}

export function createTestAllOperationsResponse(
  brokerId: string,
  numSteps: number,
  operationId: string,
  status: string,
): EventBrokerAllOperationsApiResponse {
  const opsResp: EventBrokerAllOperationsApiResponse = {
    data: [createTestOperationData(brokerId, numSteps, operationId, status)],
  }
  return opsResp
}

export function createTestOperationData(
  brokerId: string,
  numSteps: number,
  operationId: string,
  status: string,
): EventBrokerOperationDetail {
  return {
    completedTime: '2025-08-02T16:29:34Z',
    createdBy: '67tr8tku4l',
    createdTime: '2025-08-02T16:26:40Z',
    id: operationId,
    operationType: 'createService',
    progressLogs: createTestProgressLogs(numSteps, status),
    resourceId: brokerId,
    resourceType: 'service',
    status,
    type: 'operation',
  }
}

export function createTestProgressLogs(numSteps: number, status: string): ProgressLog[] {
  const progressLogs: ProgressLog[] = []
  for (let i = 0; i < numSteps; i++) {
    const progressLog: ProgressLog = {
      message: 'This is a description for the step',
      status,
      step: `This is step number ${i}`,
      stepId: `${i}`,
      timestamp: '025-08-02T16:26:41.272Z',
    }
    progressLogs.push(progressLog)
  }

  return progressLogs
}

export function createProgressLogsWithStatus(completedSteps: number, totalSteps: number): ProgressLog[] {
  const logs: ProgressLog[] = []
  for (let i = 0; i < totalSteps; i++) {
    logs.push({
      message: `This is step ${i + 1}`,
      status: i < completedSteps ? 'completed' : 'in-progress',
      step: i < completedSteps ? 'success' : 'in-progress',
      stepId: `${i}`,
      timestamp: '2025-08-02T16:26:41.272Z',
    })
  }

  return logs
}
