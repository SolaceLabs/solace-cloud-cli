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
import {BrokerVersionListApiResponse, EventBrokerServiceVersion} from '../../../types/broker-version.js'

export default class MissionctrlBrokerVersionList extends ScCommand<typeof MissionctrlBrokerVersionList> {
  static override args = {}
  static override description = `Get a list of the event broker versions available for creating event broker services.

  Use the returned Version values with --version on "sc missionctrl broker create". A service's broker
  version cannot be changed after the service is created.

  Token Permissions: [ event_broker_versions:get ]`
  static override examples = [
    '<%= config.bin %> <%= command.id %>',
    '<%= config.bin %> <%= command.id %> --org=my-org',
    '<%= config.bin %> <%= command.id %> --recommended --release-channel=LTS',
    '<%= config.bin %> <%= command.id %> --datacenter-id=eks-ca-central-1a --filter-incompatible-versions',
    '<%= config.bin %> <%= command.id %> --alias=my-alias --family-version=10.25 --all',
  ]
  static override flags = {
    alias: Flags.string({
      char: 'a',
      description: 'Organization alias to use. If not specified, uses the default organization.',
      exclusive: ['org'],
    }),
    'datacenter-id': Flags.string({
      description:
        'Id of the datacenter the versions are intended for. Required when --filter-incompatible-versions is set.',
    }),
    'family-version': Flags.string({
      description:
        'Only return versions in this broker family version, for example 10.25. The family version is generally the first two digits of the version number.',
    }),
    'filter-incompatible-versions': Flags.boolean({
      dependsOn: ['datacenter-id'],
      description:
        "Exclude versions that are incompatible with the datacenter's Kubernetes version. Requires --datacenter-id. The default value is false.",
    }),
    org: Flags.string({
      char: 'o',
      description: 'Organization ID to use. If not specified, uses the default organization or alias if specified.',
      exclusive: ['alias'],
    }),
    recommended: Flags.boolean({
      allowNo: true,
      description:
        'Only return recommended versions. Use --no-recommended to return only versions that are not recommended. If not specified, all versions are returned.',
    }),
    'release-channel': Flags.string({
      description:
        "Filter the versions by release channel. 'LTS' is an annual release with two years of support and maintenance releases, 'ROLLING' is a bi-weekly release introducing new features, and 'DECLINED' versions are unsupported.",
      options: ['PREVIEW', 'PRODUCTION', 'PRODUCTION_LTS', 'LTS', 'ROLLING', 'DECLINED'],
    }),
    ...paginationFlags('event broker versions', {pageNumber: 'p', pageSize: 's'}),
    sort: Flags.string({
      description:
        'The query (fieldName:<asc/desc>) used to sort the version list in the response. Defaults to version:desc.',
    }),
  }

  public async run(): Promise<BrokerVersionListApiResponse> {
    const {flags} = await this.parse(MissionctrlBrokerVersionList)

    const conn = await resolveOrgConnection(this, flags.org ?? flags.alias)

    const pageSize = flags['page-size'] ?? (flags.all ? MAX_PAGE_SIZE : DEFAULT_PAGE_SIZE)
    const pageNumber = flags['page-number'] ?? 1

    const datacenterId = flags['datacenter-id'] ?? ''
    const familyVersion = flags['family-version'] ?? ''
    const filterIncompatibleVersions = flags['filter-incompatible-versions'] ?? false
    const releaseChannel = flags['release-channel'] ?? ''

    // API url
    const buildUrl = (page: number, size: number): string => {
      let apiUrl: string = `/missionControl/eventBrokerServiceVersions?pageSize=${size}&pageNumber=${page}`
      if (flags.sort) {
        apiUrl += `&sort=${flags.sort}`
      }

      if (flags.recommended !== undefined) {
        apiUrl += `&recommended=${flags.recommended}`
      }

      if (releaseChannel) {
        apiUrl += `&releaseChannel=${releaseChannel}`
      }

      if (familyVersion) {
        apiUrl += `&familyVersion=${familyVersion}`
      }

      if (datacenterId) {
        apiUrl += `&datacenterId=${datacenterId}`
      }

      if (filterIncompatibleVersions) {
        apiUrl += `&filterIncompatibleVersions=true`
      }

      return apiUrl
    }

    // Output as table, streaming rows as each page is received when fetching all pages
    const table = createTableWriter(
      ['Version', 'Release Channel', 'Recommended', 'Release Date', 'End Of Full Support', 'Min K8s Version'],
      {
        log: (msg) => this.log(msg),
        stream: flags.all && !this.jsonEnabled(),
        streamColumnConfig: {
          0: {width: 20},
          1: {width: 16},
          2: {width: 12},
          3: {width: 22},
          4: {width: 22},
          5: {width: 16},
        },
      },
    )

    // API calls
    let resp: BrokerVersionListApiResponse | undefined
    const allData: EventBrokerServiceVersion[] = []
    for await (const page of fetchPages<EventBrokerServiceVersion, BrokerVersionListApiResponse>(conn, buildUrl, {
      all: flags.all,
      pageNumber,
      pageSize,
    })) {
      resp = page
      allData.push(...page.data)
      table.write(
        page.data.map((item: EventBrokerServiceVersion) => [
          item.version,
          item.releaseChannel,
          item.recommended,
          item.releaseDate,
          item.endOfFullSupport,
          item.minimumK8sVersion,
        ]),
      )
    }

    table.end()

    // Return raw json if --json flag is set
    return {...resp, data: allData}
  }
}
