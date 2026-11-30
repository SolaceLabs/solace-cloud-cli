import {ScCommand} from '@dishantlangayan/sc-cli-core'
import {Flags} from '@oclif/core'

import {resolveOrgConnection} from '../../../lib/org-utils.js'
import {
  createTableWriter,
  DEFAULT_PAGE_SIZE,
  fetchPages,
  MAX_PAGE_SIZE,
  paginationFlags,
} from '../../../lib/pagination.js'
import {Datacenter, DatacenterListApiResponse} from '../../../types/datacenter.js'

export default class MissionctrlDatacenterList extends ScCommand<typeof MissionctrlDatacenterList> {
  static override args = {}
  static override description = `Get a list of the datacenters available to your account.

  Use the returned Id values with --datacenter-id on "sc missionctrl broker create". The Supported
  Service Classes column shows which service classes can be deployed to each datacenter.

  Token Permissions: [ dc:get ]`
  static override examples = [
    '<%= config.bin %> <%= command.id %>',
    '<%= config.bin %> <%= command.id %> --org=my-org',
    '<%= config.bin %> <%= command.id %> --provider=eks --datacenter-type=SolacePublic',
    '<%= config.bin %> <%= command.id %> --alias=my-alias --environment-id=abcd1234',
    '<%= config.bin %> <%= command.id %> --all',
  ]
  static override flags = {
    alias: Flags.string({
      char: 'a',
      description: 'Organization alias to use. If not specified, uses the default organization.',
      exclusive: ['org'],
    }),
    'datacenter-type': Flags.string({
      description:
        "Filter the datacenters by type of ownership. 'SolacePublic' are Public Regions shared between customers, 'SolaceDedicated' are Dedicated Regions for a single customer, 'CustomerCloud' and 'CustomerOnPrem' are Customer-Controlled Regions.",
      options: ['Unknown', 'SolacePublic', 'SolaceDedicated', 'CustomerCloud', 'CustomerOnPrem'],
    }),
    'environment-id': Flags.string({
      description:
        'Filter the datacenters by the id of their environment. Public datacenters cannot be filtered by environment.',
    }),
    org: Flags.string({
      char: 'o',
      description: 'Organization ID to use. If not specified, uses the default organization or alias if specified.',
      exclusive: ['alias'],
    }),
    provider: Flags.string({
      description:
        "Filter the datacenters by Kubernetes provider: 'aks' (Azure), 'eks' (AWS), 'gcp' (Google), 'k8s' (other), 'container' (Customer-Controlled Containers). 'aws' and 'azure' are deprecated VM-based providers.",
      options: ['aks', 'aws', 'azure', 'container', 'eks', 'gcp', 'k8s'],
    }),
    'sam-enabled': Flags.boolean({
      allowNo: true,
      description:
        'Filter the datacenters by whether SAM is enabled. If not specified, datacenters are returned regardless of their SAM state.',
    }),
    ...paginationFlags('datacenters', {pageNumber: 'p', pageSize: 's'}),
    sort: Flags.string({
      description:
        'The query (fieldName:<asc/desc>) used to sort the datacenter list in the response. Defaults to name:asc,datacenterType:asc.',
    }),
  }

  public async run(): Promise<DatacenterListApiResponse> {
    const {flags} = await this.parse(MissionctrlDatacenterList)

    const conn = await resolveOrgConnection(this, flags.org ?? flags.alias)

    const pageSize = flags['page-size'] ?? (flags.all ? MAX_PAGE_SIZE : DEFAULT_PAGE_SIZE)
    const pageNumber = flags['page-number'] ?? 1

    const datacenterType = flags['datacenter-type'] ?? ''
    const environmentId = flags['environment-id'] ?? ''
    const samEnabled = flags['sam-enabled']

    // API url
    const buildUrl = (page: number, size: number): string => {
      let apiUrl: string = `/missionControl/datacenters?pageSize=${size}&pageNumber=${page}`
      if (flags.sort) {
        apiUrl += `&sort=${flags.sort}`
      }

      if (datacenterType) {
        apiUrl += `&datacenterType=${datacenterType}`
      }

      if (flags.provider) {
        apiUrl += `&provider=${flags.provider}`
      }

      if (environmentId) {
        apiUrl += `&environmentId=${environmentId}`
      }

      if (samEnabled !== undefined) {
        apiUrl += `&samEnabled=${samEnabled}`
      }

      return apiUrl
    }

    // Output as table, streaming rows as each page is received when fetching all pages
    const table = createTableWriter(
      ['Name', 'Id', 'Type', 'Provider', 'Oper State', 'Supported Service Classes'],
      {
        columnConfig: {5: {width: 40, wrapWord: true}},
        log: (msg) => this.log(msg),
        stream: flags.all && !this.jsonEnabled(),
        streamColumnConfig: {
          0: {width: 20, wrapWord: true},
          1: {width: 24},
          2: {width: 18},
          3: {width: 10},
          4: {width: 11},
          5: {width: 40, wrapWord: true},
        },
      },
    )

    // API calls
    let resp: DatacenterListApiResponse | undefined
    const allData: Datacenter[] = []
    for await (const page of fetchPages<Datacenter, DatacenterListApiResponse>(conn, buildUrl, {
      all: flags.all,
      pageNumber,
      pageSize,
    })) {
      resp = page
      allData.push(...page.data)
      table.write(
        page.data.map((item: Datacenter) => [
          item.name,
          item.id,
          item.datacenterType,
          item.provider,
          item.operState,
          (item.supportedServiceClasses ?? []).join(', '),
        ]),
      )
    }

    table.end()

    // Return raw json if --json flag is set
    return {...resp, data: allData}
  }
}
