import type { Right } from './design.ts'
/** Each right after "can" or "the right to". */
export const RIGHT_WORDS: Record<Right, string> = {
  GenericAll: 'have full control of', GenericWrite: 'write to', WriteDacl: 'change the permissions of', WriteOwner: 'become the owner of', Owns: 'own', ForceChangePassword: 'reset passwords in',
  AddMember: 'add members to', AddSelf: 'join', AddKeyCredentialLink: 'add a sign-in key to', WriteSPN: 'mark as a service', ReadLAPSPassword: 'read the administrator password of',
  AddAllowedToAct: 'decide who acts for others on', WriteGPLink: 'choose the policies of', GetChanges: 'copy the directory of', GetChangesAll: 'copy the passwords of',
}
