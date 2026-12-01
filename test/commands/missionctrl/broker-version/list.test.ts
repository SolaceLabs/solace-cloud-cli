import {OrgManager, renderTable, ScConnection} from '@dishantlangayan/sc-cli-core'
import {runCommand} from '@oclif/test'
import {expect} from 'chai'
import * as sinon from 'sinon'

import MissionctrlBrokerVersionList from '../../../../src/commands/missionctrl/broker-version/list.js'
import {EventBrokerServiceVersion} from '../../../../src/types/broker-version'
import {aBrokerVersion, restoreStdoutIsTTY, setStdoutIsTTY} from '../../../util/test-utils'

const aPagination = (pageNumber: number, pageSize: number, count: number, totalPages: number) => ({
  pagination: {count, nextPage: null, pageNumber, pageSize, totalPages},
})

const toRows = (versions: EventBrokerServiceVersion[]) => [
  ['Version', 'Release Channel', 'Recommended', 'Release Date', 'End Of Full Support', 'Min K8s Version'],
  ...versions.map((item: EventBrokerServiceVersion) => [
    item.version,
    item.releaseChannel,
    item.recommended,
    item.releaseDate,
    item.endOfFullSupport,
    item.minimumK8sVersion,
  ]),
]

describe('missionctrl:broker-version:list', () => {
  const defaultPageSize = 10
  const defaultPageNumber = 1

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
      .stub(MissionctrlBrokerVersionList.prototype as unknown as Record<string, unknown>, 'getOrgManager')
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

  it('runs missionctrl:broker-version:list', async () => {
    // Arrange
    const versions = {
      data: [aBrokerVersion('10.25.0.61-7', 'LTS', true), aBrokerVersion('10.26.1.14-3', 'ROLLING', false)],
      meta: aPagination(1, 10, 2, 1),
    }
    scConnStub.returns(Promise.resolve(versions))

    // Act
    const {stdout} = await runCommand('missionctrl:broker-version:list')

    // Assert
    expect(orgManagerStub.getDefaultOrg.calledOnce).to.be.true
    expect(orgManagerStub.createConnection.calledWith('default-org')).to.be.true
    expect(scConnStub.getCall(0).args[0]).to.contain(`?pageSize=${defaultPageSize}&pageNumber=${defaultPageNumber}`)
    expect(stdout).to.contain(renderTable(toRows(versions.data)))
  })

  it('passes --recommended and --release-channel as query parameters', async () => {
    // Arrange
    scConnStub.returns(
      Promise.resolve({data: [aBrokerVersion('10.25.0.61-7', 'LTS', true)], meta: aPagination(1, 10, 1, 1)}),
    )

    // Act
    await runCommand('missionctrl:broker-version:list --recommended --release-channel=LTS')

    // Assert
    const url = scConnStub.getCall(0).args[0]
    expect(url).to.contain('&recommended=true')
    expect(url).to.contain('&releaseChannel=LTS')
  })

  it('omits recommended when the flag is not provided', async () => {
    // Arrange
    scConnStub.returns(
      Promise.resolve({data: [aBrokerVersion('10.25.0.61-7', 'LTS', true)], meta: aPagination(1, 10, 1, 1)}),
    )

    // Act
    await runCommand('missionctrl:broker-version:list')

    // Assert
    expect(scConnStub.getCall(0).args[0]).to.not.contain('recommended')
  })

  it('requires --datacenter-id when --filter-incompatible-versions is set', async () => {
    // Act
    const result = await runCommand('missionctrl:broker-version:list --filter-incompatible-versions')

    // Assert
    expect(result.error).to.exist
    expect(scConnStub.called).to.be.false
  })

  it('sends filterIncompatibleVersions with a datacenter id', async () => {
    // Arrange
    scConnStub.returns(
      Promise.resolve({data: [aBrokerVersion('10.25.0.61-7', 'LTS', true)], meta: aPagination(1, 10, 1, 1)}),
    )

    // Act
    await runCommand(
      'missionctrl:broker-version:list --datacenter-id=eks-ca-central-1a --filter-incompatible-versions',
    )

    // Assert
    const url = scConnStub.getCall(0).args[0]
    expect(url).to.contain('&datacenterId=eks-ca-central-1a')
    expect(url).to.contain('&filterIncompatibleVersions=true')
  })

  it('uses specified alias when --alias provided', async () => {
    // Arrange
    scConnStub.returns(
      Promise.resolve({data: [aBrokerVersion('10.25.0.61-7', 'LTS', true)], meta: aPagination(1, 10, 1, 1)}),
    )

    // Act
    await runCommand('missionctrl:broker-version:list --alias=test-alias')

    // Assert
    expect(orgManagerStub.getOrg.calledWith('test-alias')).to.be.true
    expect(orgManagerStub.createConnection.calledWith('test-alias')).to.be.true
    expect(orgManagerStub.getDefaultOrg.called).to.be.false
  })
})
