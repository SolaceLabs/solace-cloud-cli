import {describeError, logger, printObjectAsKeyValueTable, ScCommand} from '@dishantlangayan/sc-cli-core'
import {confirm} from '@inquirer/prompts'
import {Flags} from '@oclif/core'

import {resolveOrgConnection} from '../../../lib/org-utils.js'
import {EventBrokerListApiResponse, EventBrokerOperationApiResponse} from '../../../types/broker.js'

export default class MissionctrlBrokerDelete extends ScCommand<typeof MissionctrlBrokerDelete> {
  static override args = {}
  static override description = `Delete a service using its unique identifier.

Your token must have one of the permissions listed in the Token Permissions.

Token Permissions: [ \`services:delete\` **or** \`services:delete:self\` **or** \`mission_control:access\` ]`
  static override examples = [
    '<%= config.bin %> <%= command.id %> --broker-id=MyBrokerId',
    '<%= config.bin %> <%= command.id %> --name=MyBrokerName',
    '<%= config.bin %> <%= command.id %> --org=my-org --broker-id=MyBrokerId',
    '<%= config.bin %> <%= command.id %> --alias=my-alias --name=MyBrokerName',
    '<%= config.bin %> <%= command.id %> --broker-id=MyBrokerId --no-prompt',
  ]
  static override flags = {
    alias: Flags.string({
      char: 'a',
      description: 'Organization alias to use. If not specified, uses the default organization.',
      exclusive: ['org'],
    }),
    'broker-id': Flags.string({
      char: 'b',
      description: 'Id of the event broker service.',
      exactlyOne: ['broker-id', 'name'],
    }),
    name: Flags.string({
      char: 'n',
      description: 'Name of the event broker service.',
      exactlyOne: ['broker-id', 'name'],
    }),
    'no-prompt': Flags.boolean({
      default: false,
      description: 'Skip confirmation prompt and assume Yes',
    }),
    org: Flags.string({
      char: 'o',
      description: 'Organization ID to use. If not specified, uses the default organization or alias if specified.',
      exclusive: ['alias'],
    }),
  }

  public async run(): Promise<EventBrokerOperationApiResponse> {
    const {flags} = await this.parse(MissionctrlBrokerDelete)

    const name = flags.name ?? ''
    const brokerId = flags['broker-id'] ?? ''

    const conn = await resolveOrgConnection(this, flags.org ?? flags.alias)

    // API url
    let apiUrl: string = `/missionControl/eventBrokerServices`
    let brokerIdToDelete: string | undefined = brokerId

    // If broker name was provided, get the broker matching provided name and delete. If more than one broker matches, an error will be thrown.
    // If broker id was provided, delete broker with that id
    if (name) {
      // API call to get broker by name
      const getBrokersApiUrl = `${apiUrl}?customAttributes=name=="${name}"`
      const resp = await conn.get<EventBrokerListApiResponse>(getBrokersApiUrl)
      logger.debug('Looked up broker by name', {ids: resp.data.map(({id}) => id), name})
      if (resp.data.length === 0) {
        this.error(`No brokers found with name: ${name}.`)
      } else if (resp.data.length > 1) {
        this.error(
          `Multiple event broker services found with: ${name}. Exactly one broker must match the provided name.`,
        )
      } else {
        brokerIdToDelete = resp.data[0]?.id
      }
    }

    // Confirm deletion unless --no-prompt flag is set
    if (!flags['no-prompt']) {
      const brokerIdentifier = name || brokerId
      try {
        const shouldProceed = await confirm({
          default: false,
          message: `Are you sure you want to delete the broker '${brokerIdentifier}'?`,
        })

        if (!shouldProceed) {
          this.log('Deletion cancelled.')
          this.exit(0)
        }
      } catch (error) {
        // User cancelled the confirmation (Ctrl+C)
        logger.debug('Prompt did not complete', describeError(error))
        this.log('Deletion cancelled.')
        this.exit(0)
      }
    }

    // API call to delete environment by id
    apiUrl += `/${brokerIdToDelete}`
    const resp = await conn.delete<EventBrokerOperationApiResponse>(apiUrl)

    // Display results
    this.log(printObjectAsKeyValueTable(resp.data as unknown as Record<string, unknown>))

    return resp
  }
}
