const express = require('express')
const authControler = require('./../controllers/authControler')

const router = express.Router();

 router.route('/signup')
             .post(authControler.signup)

 router.route('/login')
             .post(authControler.login)

module.exports = router