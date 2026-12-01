import {OrgManager, renderTable, ScConnection} from '@dishantlangayan/sc-cli-core'
import {runCommand} from '@oclif/test'
import {expect} from 'chai'
import * as sinon from 'sinon'

import MissionctrlServiceClassList from '../../../../src/commands/missionctrl/service-class/list.js'
import {ServiceClass} from '../../../../src/types/service-class'
import {aServiceClass, restoreStdoutIsTTY, setStdoutIsTTY} from '../../../util/test-utils'

describe('missionctrl:service-class:list', () => {
  let orgManagerStub: sinon.SinonStubbedInstance<OrgManager>
  let getOrgManagerStub: sinon.SinonStub
  let scConnStub: sinon.SinonStub

  let stdoutIsTTY: PropertyDescriptor | undefined

  beforeEach(() => {
    // Default to non-TTY output so results don't depend on where the tests are run
    stdoutIsTTY = Object.getOwnPropertyDescriptor(process.stdout, 'isTTY')
    setStdoutIsTTY(false)

    // Stub OrgManager
    orgManagerStub = sinon.createStubInstance(OrgManager)
    getOrgManagerStub = sinon
      .stub(MissionctrlServiceClassList.prototype as unknown as Record<string, unknown>, 'getOrgManager')
      .resolves(orgManagerStub)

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

    // Stub createConnection to return a mock ScConnection
    const mockConnection = new ScConnection('https://api.solace.cloud', 'test-token')
    orgManagerStub.createConnection.resolves(mockConnection)

    // Stub ScConnection.get
    scConnStub = sinon.stub(ScConnection.prototype, 'get')
  })

  afterEach(() => {
    getOrgManagerStub.restore()
    scConnStub.restore()
    restoreStdoutIsTTY(stdoutIsTTY)
  })

  it('runs missionctrl:service-class:list', async () => {
    // Arrange
    const serviceClasses = {
      data: [
        aServiceClass('DEVELOPER', 'Developer', 100, 25),
        aServiceClass('ENTERPRISE_250_HIGHAVAILABILITY', 'Enterprise 250', 250, 50),
      ],
    }
    scConnStub.returns(Promise.resolve(serviceClasses))

    // Expected
    const expectedRows = [
      ['Name', 'Id', 'Connections', 'Max Spool (GB)', 'HA Capable', 'Scaling Tier'],
      ...serviceClasses.data.map((item: ServiceClass) => [
        item.name,
        item.id,
        item.vpnConnections,
        item.vpnMaxSpoolSize,
        item.highAvailabilityCapable,
        item.brokerScalingTier,
      ]),
    ]

    // Act
    const {stdout} = await runCommand('missionctrl:service-class:list')

    // Assert
    expect(orgManagerStub.getDefaultOrg.calledOnce).to.be.true
    expect(orgManagerStub.createConnection.calledWith('default-org')).to.be.true
    expect(scConnStub.getCall(0).args[0]).to.equal('/missionControl/serviceClasses')
    expect(stdout).to.contain(renderTable(expectedRows))
  })

  it('passes --broker-family-version as a query parameter', async () => {
    // Arrange
    scConnStub.returns(Promise.resolve({data: [aServiceClass('DEVELOPER', 'Developer', 100, 25)]}))

    // Act
    await runCommand('missionctrl:service-class:list --broker-family-version=10.25')

    // Assert
    expect(scConnStub.getCall(0).args[0]).to.equal('/missionControl/serviceClasses?brokerFamilyVersion=10.25')
  })

  it('returns the raw response with --json', async () => {
    // Arrange
    scConnStub.returns(
      Promise.resolve({
        data: [
          aServiceClass('DEVELOPER', 'Developer', 100, 25),
          aServiceClass('ENTERPRISE_250_STANDALONE', 'Enterprise 250 Standalone', 250, 50),
        ],
      }),
    )

    // Act
    const {stdout} = await runCommand('missionctrl:service-class:list --json')

    // Assert
    const json = JSON.parse(stdout)
    expect(json.data.map((s: ServiceClass) => s.id)).to.deep.equal(['DEVELOPER', 'ENTERPRISE_250_STANDALONE'])
  })

  it('uses specified alias when --alias provided', async () => {
    // Arrange
    scConnStub.returns(Promise.resolve({data: [aServiceClass('DEVELOPER', 'Developer', 100, 25)]}))

    // Act
    await runCommand('missionctrl:service-class:list --alias=test-alias')

    // Assert
    expect(orgManagerStub.getOrg.calledWith('test-alias')).to.be.true
    expect(orgManagerStub.createConnection.calledWith('test-alias')).to.be.true
    expect(orgManagerStub.getDefaultOrg.called).to.be.false
  })
})
