import {OrgManager, renderTable, ScConnection} from '@dishantlangayan/sc-cli-core'
import {runCommand} from '@oclif/test'
import {expect} from 'chai'
import * as sinon from 'sinon'

import MissionctrlBrokerOpstatus from '../../../../src/commands/missionctrl/broker/opstatus.js'
import {
  EventBrokerAllOperationsApiResponse,
  EventBrokerOperationApiResponse,
  EventBrokerOperationDetail,
} from '../../../../src/types/broker.js'
import {
  createProgressLogsWithStatus,
  createTestAllOperationsResponse,
} from '../../../util/test-utils.js'

const anOperation = (completedSteps: number, status: string) => ({
  createdTime: '2025-08-02T16:26:40Z',
  id: 'MyOperationId',
  operationType: 'createService',
  progressLogs: createProgressLogsWithStatus(completedSteps, 3),
  status,
})

describe('missionctrl:broker:opstatus', () => {
  const brokerName: string = 'MyTestBrokerName'
  const brokerId: string = 'MyTestBrokerId'
  const operationId: string = 'MyOperationId'
  let orgManagerStub: sinon.SinonStubbedInstance<OrgManager>
  let getOrgManagerStub: sinon.SinonStub
  let scConnStub: sinon.SinonStub

  beforeEach(() => {
    // Stub OrgManager
    orgManagerStub = sinon.createStubInstance(OrgManager)
    getOrgManagerStub = sinon.stub(
      MissionctrlBrokerOpstatus.prototype as unknown as Record<string, unknown>,
      'getOrgManager',
    ).resolves(orgManagerStub)

    // Set up default org behavior
    orgManagerStub.getDefaultOrg.resolves({
      accessToken: 'test-token',
      orgId: 'default-org',
    })

    // Set up getOrg behavior for specific org/alias lookups
    orgManagerStub.getOrg.callsFake(async (identifier: string) => {
      if (identifier === 'test-org' || identifier === 'test-alias') {
        return {
          accessToken: 'test-token',
          alias: identifier === 'test-alias' ? 'test-alias' : undefined,
          orgId: 'test-org-id',
        }
      }

      return null
    })

    // Stub createConnection
    const mockConnection = new ScConnection('https://api.solace.cloud', 'test-token')
    orgManagerStub.createConnection.resolves(mockConnection)

    // Stub ScConnection methods
    scConnStub = sinon.stub(ScConnection.prototype, 'get')
  })

  afterEach(() => {
    getOrgManagerStub.restore()
    scConnStub.restore()
  })

  it('runs missionctrl:broker:opstatus cmd', async () => {
    const {stdout} = await runCommand('missionctrl:broker:opstatus')
    expect(stdout).to.contain('')
  })

  it(`runs missionctrl:broker:opstatus -b ${brokerId}`, async () => {
    // Arrange
    const opsResponse = createTestAllOperationsResponse(brokerId, 5, operationId, 'in-progress')
    scConnStub.returns(Promise.resolve(opsResponse))

    const opStatusArray = [
      ['Operation Id', 'Operation Type', 'Status', 'Created Time', 'Completed Time'],
      ...opsResponse.data.map((item: EventBrokerOperationDetail) => [
        item.id,
        item.operationType,
        item.status,
        item.createdTime,
        item.completedTime,
      ]),
    ]

    // Act
    const {stdout} = await runCommand(`missionctrl:broker:opstatus -b ${brokerId}`)

    // Assert
    expect(orgManagerStub.getDefaultOrg.calledOnce).to.be.true
    expect(orgManagerStub.createConnection.calledWith('default-org')).to.be.true
    expect(stdout).to.contain(renderTable(opStatusArray))
  })

  it(`runs missionctrl:broker:opstatus -n ${brokerName}`, async () => {
    // Arrange
    // Mock response for broker lookup by name
    const brokerListResponse = {
      data: [
        {
          adminState: 'enabled',
          createdBy: 'test-user',
          createdTime: '2025-08-02T16:26:40Z',
          id: brokerId,
          name: brokerName,
        },
      ],
      meta: {
        pagination: {
          count: 1,
          nextPage: null,
          pageNumber: 1,
          pageSize: 20,
          totalPages: 1,
        },
      },
    }

    const opsResponse = createTestAllOperationsResponse(brokerId, 5, operationId, 'in-progress')

    // First call gets broker by name, second call gets operation status
    scConnStub
      .onFirstCall()
      .returns(Promise.resolve(brokerListResponse))
      .onSecondCall()
      .returns(Promise.resolve(opsResponse))

    const opStatusArray = [
      ['Operation Id', 'Operation Type', 'Status', 'Created Time', 'Completed Time'],
      ...opsResponse.data.map((item: EventBrokerOperationDetail) => [
        item.id,
        item.operationType,
        item.status,
        item.createdTime,
        item.completedTime,
      ]),
    ]

    // Act
    const {stdout} = await runCommand(`missionctrl:broker:opstatus -n ${brokerName}`)

    // Assert
    expect(scConnStub.callCount).to.equal(2) // Should make two API calls
    expect(scConnStub.firstCall.args[0]).to.contain(`customAttributes=name=="${brokerName}"`) // First call should lookup by name
    expect(scConnStub.secondCall.args[0]).to.contain(`/missionControl/eventBrokerServices/${brokerId}/operations`) // Second call should use found broker ID
    expect(stdout).to.contain(renderTable(opStatusArray))
  })

  it(`runs missionctrl:broker:opstatus -b ${brokerId} --show-progress --wait-ms 100`, async () => {
    // Arrange
    // First response - 1 of 3 steps completed
    const inProgressResponse: EventBrokerAllOperationsApiResponse = {
      data: [
        {
          completedTime: '',
          createdBy: '67tr8tku4l',
          createdTime: '2025-08-02T16:26:40Z',
          id: operationId,
          operationType: 'createService',
          progressLogs: createProgressLogsWithStatus(1, 3),
          resourceId: brokerId,
          resourceType: 'service',
          status: 'INPROGRESS',
          type: 'operation',
        },
      ],
    }

    // Second response - all 3 steps completed
    const completedResponse: EventBrokerOperationApiResponse = {
      data: {
        completedTime: '2025-08-02T16:29:34Z',
        createdBy: '67tr8tku4l',
        createdTime: '2025-08-02T16:26:40Z',
        id: operationId,
        operationType: 'createService',
        progressLogs: createProgressLogsWithStatus(3, 3),
        resourceId: brokerId,
        resourceType: 'service',
        status: 'SUCCEEDED',
        type: 'operation',
      },
    }

    // Mock the API calls - first returns in-progress, second returns completed
    scConnStub
      .onFirstCall()
      .returns(Promise.resolve(inProgressResponse))
      .onSecondCall()
      .returns(Promise.resolve(completedResponse))

    // Use fake timers to speed up the test
    const clock = sinon.useFakeTimers()

    const opStatusArray = [
      ['Operation Id', 'Operation Type', 'Status', 'Created Time', 'Completed Time'],
      ...inProgressResponse.data.map((item: EventBrokerOperationDetail) => [
        item.id,
        item.operationType,
        item.status,
        item.createdTime,
        item.completedTime,
      ]),
    ]

    try {
      // Act
      const commandPromise = runCommand(`missionctrl:broker:opstatus -b ${brokerId} --show-progress --wait-ms 100`)

      // Fast-forward time to skip the sleep delay
      await clock.tickAsync(200)

      const {stdout} = await commandPromise

      // Assert
      expect(scConnStub.callCount).to.be.greaterThan(1) // Should make multiple API calls for progress
      expect(scConnStub.secondCall.args[0]).to.contain('expand=progressLogs') // Second call should include expand parameter
      expect(stdout).to.contain(renderTable(opStatusArray))
    } finally {
      // Restore fake timers
      clock.restore()
    }
  })

  it('waits between polls when --show-progress is set', async () => {
    // Arrange
    const callTimes: number[] = []
    scConnStub.callsFake(async () => {
      callTimes.push(Date.now())
      if (callTimes.length === 1) return {data: [anOperation(1, 'INPROGRESS')]}
      return {data: callTimes.length < 4 ? anOperation(1, 'INPROGRESS') : anOperation(3, 'SUCCEEDED')}
    })

    // Act
    await runCommand(`missionctrl:broker:opstatus -b ${brokerId} --show-progress --wait-ms 100`)

    // Assert
    expect(callTimes).to.have.length(4)
    // Timers may fire a few milliseconds early
    expect(callTimes[2] - callTimes[1]).to.be.at.least(90)
    expect(callTimes[3] - callTimes[2]).to.be.at.least(90)
  })

  it(`runs missionctrl:broker:opstatus --alias=test-alias -b ${brokerId}`, async () => {
    // Arrange
    const opsResponse = createTestAllOperationsResponse(brokerId, 5, operationId, 'in-progress')
    scConnStub.returns(Promise.resolve(opsResponse))

    const opStatusArray = [
      ['Operation Id', 'Operation Type', 'Status', 'Created Time', 'Completed Time'],
      ...opsResponse.data.map((item: EventBrokerOperationDetail) => [
        item.id,
        item.operationType,
        item.status,
        item.createdTime,
        item.completedTime,
      ]),
    ]

    // Act
    const {stdout} = await runCommand(`missionctrl:broker:opstatus --alias=test-alias -b ${brokerId}`)

    // Assert
    expect(orgManagerStub.getOrg.calledWith('test-alias')).to.be.true
    expect(orgManagerStub.createConnection.calledWith('test-alias')).to.be.true
    expect(stdout).to.contain(renderTable(opStatusArray))
  })
})
