import {ScCommand} from '@dishantlangayan/sc-cli-core'
import {Flags} from '@oclif/core'

import {resolveOrgConnection} from '../../../lib/org-utils.js'
import {createTableWriter} from '../../../lib/pagination.js'
import {ServiceClass, ServiceClassListApiResponse} from '../../../types/service-class.js'

export default class MissionctrlServiceClassList extends ScCommand<typeof MissionctrlServiceClassList> {
  static override args = {}
  static override description = `Get a list of the service classes available in your account.

  Use the returned Id values with --service-class-id on "sc missionctrl broker create". Standalone
  service classes are only returned once they have been added to your account's Service Limits.

  Token Permissions: [ service_classes:get ]`
  static override examples = [
    '<%= config.bin %> <%= command.id %>',
    '<%= config.bin %> <%= command.id %> --org=my-org',
    '<%= config.bin %> <%= command.id %> --alias=my-alias --broker-family-version=10.25',
  ]
  static override flags = {
    alias: Flags.string({
      char: 'a',
      description: 'Organization alias to use. If not specified, uses the default organization.',
      exclusive: ['org'],
    }),
    'broker-family-version': Flags.string({
      description:
        'Only return service classes available for this broker family version, for example 10.25. If not specified, all service classes are returned.',
    }),
    org: Flags.string({
      char: 'o',
      description: 'Organization ID to use. If not specified, uses the default organization or alias if specified.',
      exclusive: ['alias'],
    }),
  }

  public async run(): Promise<ServiceClassListApiResponse> {
    const {flags} = await this.parse(MissionctrlServiceClassList)

    const conn = await resolveOrgConnection(this, flags.org ?? flags.alias)

    const brokerFamilyVersion = flags['broker-family-version'] ?? ''

    // API url - this endpoint is not paginated
    let apiUrl = '/missionControl/serviceClasses'
    if (brokerFamilyVersion) {
      apiUrl += `?brokerFamilyVersion=${brokerFamilyVersion}`
    }

    // API call
    const resp = await conn.get<ServiceClassListApiResponse>(apiUrl)

    // Output as table
    const table = createTableWriter(['Name', 'Id', 'Connections', 'Max Spool (GB)', 'HA Capable', 'Scaling Tier'], {
      log: (msg) => this.log(msg),
      stream: false,
    })
    table.write(
      resp.data.map((item: ServiceClass) => [
        item.name,
        item.id,
        item.vpnConnections,
        item.vpnMaxSpoolSize,
        item.highAvailabilityCapable,
        item.brokerScalingTier,
      ]),
    )
    table.end()

    // Return raw json if --json flag is set
    return resp
  }
}
