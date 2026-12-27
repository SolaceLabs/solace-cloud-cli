import {describeError, logger, ScCommand} from '@dishantlangayan/sc-cli-core'
import {confirm} from '@inquirer/prompts'
import {Flags} from '@oclif/core'

import {resolveOrgConnection} from '../../../lib/org-utils.js'
import {EnvironmentListApiResponse} from '../../../types/environment.js'

export default class PlatformEnvDelete extends ScCommand<typeof PlatformEnvDelete> {
  static override args = {}
  static override description = `Delete an environment using either its name or unique identifier. The default environment cannot be deleted.

  Token Permissions: [ environments:edit ]`
  static override examples = [
    '<%= config.bin %> <%= command.id %> --name=MyEnvName',
    '<%= config.bin %> <%= command.id %> --env-id=MyEnvId',
    '<%= config.bin %> <%= command.id %> --org=my-org --name=MyEnvName',
    '<%= config.bin %> <%= command.id %> --alias=my-alias --name=MyEnvName',
    '<%= config.bin %> <%= command.id %> --env-id=MyEnvId --no-prompt',
  ]
  static override flags = {
    alias: Flags.string({
      char: 'a',
      description: 'Organization alias to use. If not specified, uses the default organization.',
      exclusive: ['org'],
    }),
    'env-id': Flags.string({
      char: 'e',
      description: 'Id of the environment.',
      exactlyOne: ['env-id', 'name'],
    }),
    name: Flags.string({
      char: 'n',
      description: 'Name of the environment.',
      exactlyOne: ['env-id', 'name'],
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

  public async run(): Promise<{message: string}> {
    const {flags} = await this.parse(PlatformEnvDelete)

    const name = flags.name ?? ''
    const envId = flags['env-id'] ?? ''

    const conn = await resolveOrgConnection(this, flags.org ?? flags.alias)

    // API url
    let apiUrl: string = `/platform/environments`
    let envIdToDelete: string | undefined = envId

    // If env name provided, get the environment matching provided name and delete. If more than one environment matches, an error will be thrown.
    // If env id provided, delete environment with that id
    let foundMultiple: boolean = false
    if (name) {
      // API call to get environment by name
      const getEnvApiUrl = `${apiUrl}?name=${name}`
      const resp = await conn.get<EnvironmentListApiResponse>(getEnvApiUrl)
      logger.debug('Looked up environment by name', {ids: resp.data.map(({id}) => id), name})
      if (resp.data.length === 0) {
        this.error(`No environments found with name: ${name}.`)
      } else if (resp.data.length > 1) {
        foundMultiple = true
      } else {
        envIdToDelete = resp.data[0]?.id
      }
    }

    let message = ''
    if (foundMultiple) {
      message = `Multiple environments found with: ${name}. Exactly one environment must match the provided name.`
      this.warn(message)
    } else {
      // Confirm deletion unless --no-prompt flag is set
      if (!flags['no-prompt']) {
        const envIdentifier = name || envId
        try {
          const shouldProceed = await confirm({
            default: false,
            message: `Are you sure you want to delete the environment '${envIdentifier}'?`,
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
      apiUrl += `/${envIdToDelete}`
      await conn.delete<string>(apiUrl)
      message = `Environment with id '${envIdToDelete}' has been deleted successfully.`
      this.log(message)
    }

    // Return raw json if --json flag is set
    return {message}
  }
}
