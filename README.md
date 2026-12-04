# Files Manager

## Description
A simple platform to upload and view files, built as a summary of the
back-end trimester: authentication, Node.js, MongoDB, Redis, pagination, and
background processing.

Features:
- User authentication via a token
- List all files
- Upload a new file
- Change the permission of a file
- View a file
- Generate thumbnails for images

## Learning Objectives
- How to create an API with Express
- How to authenticate a user
- How to store data in MongoDB
- How to store temporary data in Redis
- How to set up and use a background worker

## Requirements
- Ubuntu 18.04 LTS, Node 12.x
- A running Redis server and MongoDB server
- Code linted with ESLint (`airbnb-base`)

## Setup
```
npm install
npm run start-server   # API on port 5000 (or $PORT)
npm run start-worker   # thumbnail worker
```

Environment variables:

| Variable | Default | Used for |
| --- | --- | --- |
| `PORT` | `5000` | API port |
| `DB_HOST` | `localhost` | MongoDB host |
| `DB_PORT` | `27017` | MongoDB port |
| `DB_DATABASE` | `files_manager` | MongoDB database |
| `FOLDER_PATH` | `/tmp/files_manager` | Folder where uploaded files are stored |

## Project Structure
| Path | Description |
| --- | --- |
| `utils/redis.js` | `RedisClient` with `isAlive`, `get`, `set` (with expiration), and `del` |
| `utils/db.js` | `DBClient` with `isAlive`, `nbUsers`, and `nbFiles`, plus an ObjectId helper |
| `utils/auth.js` | Resolves the user from the `X-Token` header |
| `server.js` | Express server that loads every route from `routes/index.js` |
| `routes/index.js` | All API endpoints |
| `controllers/AppController.js` | `/status` and `/stats` |
| `controllers/UsersController.js` | User creation and `/users/me` |
| `controllers/AuthController.js` | Basic-auth sign-in and sign-out with Redis tokens |
| `controllers/FilesController.js` | Upload, show, list, publish, unpublish, and file content |
| `worker.js` | Bull worker that generates 500, 250, and 100 px thumbnails |

## API
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/status` | - | `{ "redis": true, "db": true }` |
| GET | `/stats` | - | Number of users and files |
| POST | `/users` | - | Create a user from `email` and `password` (stored as SHA1) |
| GET | `/connect` | Basic | Returns a token valid for 24 hours |
| GET | `/disconnect` | `X-Token` | Deletes the token |
| GET | `/users/me` | `X-Token` | Current user's `id` and `email` |
| POST | `/files` | `X-Token` | Create a folder, file, or image (`data` in Base64) |
| GET | `/files/:id` | `X-Token` | One of the user's files |
| GET | `/files` | `X-Token` | The user's files, filtered by `parentId`, 20 per `page` |
| PUT | `/files/:id/publish` | `X-Token` | Set `isPublic` to `true` |
| PUT | `/files/:id/unpublish` | `X-Token` | Set `isPublic` to `false` |
| GET | `/files/:id/data` | Optional | File content with its MIME type, `?size=500\|250\|100` for thumbnails |

## Usage
```
curl 0.0.0.0:5000/users -XPOST -H "Content-Type: application/json" \
  -d '{ "email": "bob@dylan.com", "password": "toto1234!" }'
curl 0.0.0.0:5000/connect -H "Authorization: Basic Ym9iQGR5bGFuLmNvbTp0b3RvMTIzNCE="
curl -XPOST 0.0.0.0:5000/files -H "X-Token: <token>" -H "Content-Type: application/json" \
  -d '{ "name": "myText.txt", "type": "file", "data": "SGVsbG8gV2Vic3RhY2shCg==" }'
curl 0.0.0.0:5000/files/<id>/data -H "X-Token: <token>"
```
