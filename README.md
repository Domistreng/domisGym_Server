# Domis Gym – Backend

Domis Gym Backend is a server-side application that powers the Domis Gym workout tracking app, handling data storage, analytics, and multi-user access at scale.

## Overview

The backend exposes APIs for logging workouts, managing users, and retrieving training history. It is designed to support many users at once, enabling mentoring, co-op workouts, and concurrent access from multiple client devices.

## Features

- Workout data API: Endpoints for creating, reading, updating, and deleting workout sessions, exercises, sets, and notes.  
- Multi-user support: Architecture and database schema designed to handle many concurrent users and sessions simultaneously.  
- Mentoring and co-op: Supports scenarios where multiple users (e.g., coach and trainee) interact with shared or related workout data.  
- Cloud SQL persistence: Stores all workout data in a cloud-hosted SQL database for reliability and long-term history.  
- Authentication & authorization: Secures access to user-specific workout data and protected routes.  

## Tech Stack

- **Server**: Implemented with a modern backend framework (e.g., Node.js/Express, NestJS, or similar).  
- Database: Cloud-hosted SQL database (e.g., PostgreSQL, MySQL, or another relational system) for structured workout and user data.  
- ORM / query layer: Uses an ORM or query builder to manage schemas, migrations, and data access.  
- Auth: Token-based authentication (such as JWT) and user session handling.  

## Getting Started

Clone the backend repository and install dependencies:

```bash
git clone https://github.com/Domistreng/domisGym_Server
cd domis-gym-backend
npm install
# or
yarn install
