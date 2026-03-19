import {
  fromCognitoIdentityPool,
} from '@aws-sdk/credential-providers'
import { CognitoIdentityClient, GetIdCommand } from '@aws-sdk/client-cognito-identity'
import { S3Client, PutObjectCommand, ListObjectsV2Command, GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

const REGION = import.meta.env.VITE_AWS_REGION
const BUCKET = import.meta.env.VITE_S3_BUCKET_NAME
const IDENTITY_POOL_ID = import.meta.env.VITE_COGNITO_IDENTITY_POOL_ID
const USER_POOL_ID = import.meta.env.VITE_COGNITO_USER_POOL_ID

const getLoginProviderKey = () => `cognito-idp.${REGION}.amazonaws.com/${USER_POOL_ID}`

// NOTE: This assumes you've already authenticated the user against the
// Cognito User Pool and have an Id token. Wiring that auth flow is left
// to you; this file focuses on S3 interaction once credentials exist.

export const getS3Client = (idToken) => {
  const loginProviderKey = getLoginProviderKey()
  const credentials = fromCognitoIdentityPool({
    identityPoolId: IDENTITY_POOL_ID,
    clientConfig: { region: REGION },
    logins: {
      [loginProviderKey]: idToken,
    },
  })

  return new S3Client({
    region: REGION,
    credentials,
  })
}

export const getIdentityIdFromToken = async (idToken) => {
  const client = new CognitoIdentityClient({ region: REGION })
  const loginProviderKey = getLoginProviderKey()
  const command = new GetIdCommand({
    IdentityPoolId: IDENTITY_POOL_ID,
    Logins: {
      [loginProviderKey]: idToken,
    },
  })
  const res = await client.send(command)
  if (!res.IdentityId) {
    throw new Error('Could not resolve Cognito IdentityId from token.')
  }
  return res.IdentityId
}

export const uploadHtmlFile = async ({ s3, file, userSub }) => {
  const key = `private/${userSub}/${file.name}`

  const arrayBuffer = await file.arrayBuffer()
  const body = new Uint8Array(arrayBuffer)

  const command = new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: body,
    ContentType: 'text/html',
  })
  await s3.send(command)
  return { key }
}

export const listUserFiles = async ({ s3, userSub }) => {
  const prefix = `private/${userSub}/`
  const command = new ListObjectsV2Command({
    Bucket: BUCKET,
    Prefix: prefix,
  })
  const res = await s3.send(command)
  return (res.Contents ?? [])
    .filter((obj) => obj.Key && obj.Key !== prefix)
    .map((obj) => ({
      key: obj.Key,
      name: obj.Key.replace(prefix, ''),
      size: obj.Size,
      lastModified: obj.LastModified,
    }))
}

export const createPresignedViewUrl = async ({ s3, key, expiresInSeconds = 60 * 60 * 24 * 7 }) => {
  const command = new GetObjectCommand({
    Bucket: BUCKET,
    Key: key,
    ResponseContentType: 'text/html',
  })
  return getSignedUrl(s3, command, { expiresIn: expiresInSeconds })
}

