import {OrgManager, renderTable, ScConnection} from '@dishantlangayan/sc-cli-core'
import {runCommand} from '@oclif/test'
import {expect} from 'chai'
import * as sinon from 'sinon'

import MissionctrlDatacenterList from '../../../../src/commands/missionctrl/datacenter/list.js'
import {Datacenter} from '../../../../src/types/datacenter'
import {aDatacenter, restoreStdoutIsTTY, setStdoutIsTTY} from '../../../util/test-utils'

const aPagination = (pageNumber: number, pageSize: number, count: number, totalPages: number) => ({
  pagination: {count, nextPage: null, pageNumber, pageSize, totalPages},
})

const toRows = (datacenters: Datacenter[]) => [
  ['Name', 'Id', 'Type', 'Provider', 'Oper State', 'Supported Service Classes'],
  ...datacenters.map((item: Datacenter) => [
    item.name,
    item.id,
    item.datacenterType,
    item.provider,
    item.operState,
    (item.supportedServiceClasses ?? []).join(', '),
  ]),
]

describe('missionctrl:datacenter:list', () => {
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
      .stub(MissionctrlDatacenterList.prototype as unknown as Record<string, unknown>, 'getOrgManager')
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

  it('runs missionctrl:datacenter:list', async () => {
    // Arrange
    const datacenters = {
      data: [
        aDatacenter('eks-ca-central-1a', 'Canada Central', 'eks', 'SolacePublic'),
        aDatacenter('gcp-us-east1', 'US East', 'gcp', 'SolacePublic'),
      ],
      meta: aPagination(1, 10, 2, 1),
    }
    scConnStub.returns(Promise.resolve(datacenters))

    // Act
    const {stdout} = await runCommand('missionctrl:datacenter:list')

    // Assert
    expect(orgManagerStub.getDefaultOrg.calledOnce).to.be.true
    expect(orgManagerStub.createConnection.calledWith('default-org')).to.be.true
    expect(scConnStub.getCall(0).args[0]).to.contain(`?pageSize=${defaultPageSize}&pageNumber=${defaultPageNumber}`)
    expect(stdout).to.contain(renderTable(toRows(datacenters.data), {5: {width: 40, wrapWord: true}}))
  })

  it('passes --provider, --datacenter-type and --environment-id as query parameters', async () => {
    // Arrange
    scConnStub.returns(
      Promise.resolve({
        data: [aDatacenter('eks-ca-central-1a', 'Canada Central', 'eks', 'SolacePublic')],
        meta: aPagination(1, 10, 1, 1),
      }),
    )

    // Act
    await runCommand(
      'missionctrl:datacenter:list --provider=eks --datacenter-type=SolacePublic --environment-id=abcd1234',
    )

    // Assert
    const url = scConnStub.getCall(0).args[0]
    expect(url).to.contain('&datacenterType=SolacePublic')
    expect(url).to.contain('&provider=eks')
    expect(url).to.contain('&environmentId=abcd1234')
  })

  it('sends samEnabled=false when --no-sam-enabled is provided', async () => {
    // Arrange
    scConnStub.returns(
      Promise.resolve({
        data: [aDatacenter('eks-ca-central-1a', 'Canada Central', 'eks', 'SolacePublic')],
        meta: aPagination(1, 10, 1, 1),
      }),
    )

    // Act
    await runCommand('missionctrl:datacenter:list --no-sam-enabled')

    // Assert
    expect(scConnStub.getCall(0).args[0]).to.contain('&samEnabled=false')
  })

  it('omits samEnabled when the flag is not provided', async () => {
    // Arrange
    scConnStub.returns(
      Promise.resolve({
        data: [aDatacenter('eks-ca-central-1a', 'Canada Central', 'eks', 'SolacePublic')],
        meta: aPagination(1, 10, 1, 1),
      }),
    )

    // Act
    await runCommand('missionctrl:datacenter:list')

    // Assert
    expect(scConnStub.getCall(0).args[0]).to.not.contain('samEnabled')
  })

  it('runs missionctrl:datacenter:list --all and fetches every page', async () => {
    // Arrange
    const page1 = [aDatacenter('eks-ca-central-1a', 'Canada Central', 'eks', 'SolacePublic')]
    const page2 = [aDatacenter('gcp-us-east1', 'US East', 'gcp', 'SolacePublic')]
    scConnStub.onCall(0).resolves({data: page1, meta: aPagination(1, 1, 1, 2)})
    scConnStub.onCall(1).resolves({data: page2, meta: aPagination(2, 1, 1, 2)})

    // Act
    const {stdout} = await runCommand('missionctrl:datacenter:list --all -s 1')

    // Assert
    expect(scConnStub.callCount).to.equal(2)
    expect(scConnStub.getCall(0).args[0]).to.contain('?pageSize=1&pageNumber=1')
    expect(scConnStub.getCall(1).args[0]).to.contain('?pageSize=1&pageNumber=2')
    expect(stdout).to.contain(renderTable(toRows([...page1, ...page2]), {5: {width: 40, wrapWord: true}}))
  })

  it('uses specified alias when --alias provided', async () => {
    // Arrange
    scConnStub.returns(
      Promise.resolve({
        data: [aDatacenter('eks-ca-central-1a', 'Canada Central', 'eks', 'SolacePublic')],
        meta: aPagination(1, 10, 1, 1),
      }),
    )

    // Act
    await runCommand('missionctrl:datacenter:list --alias=test-alias')

    // Assert
    expect(orgManagerStub.getOrg.calledWith('test-alias')).to.be.true
    expect(orgManagerStub.createConnection.calledWith('test-alias')).to.be.true
    expect(orgManagerStub.getDefaultOrg.called).to.be.false
  })
})
