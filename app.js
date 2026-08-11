const express = require('express')
const path = require('path')
const fs = require('fs')
const morgan = require('morgan')
const AppError = require('./utils/appError')
const globalErrorHandler = require('./controllers/errorControler')
const cookieParser = require('cookie-parser')
const app = express()
app.use(express.json())
app.use(morgan('dev'))
const cors = require('cors')

const allowed = ["http://localhost:5174", "http://127.0.0.1:5173" , "http://127.0.0.1:3000" , "http://localhost:5173"];
app.use(cors({
  origin: (origin, cb) => { // origin is undefined for same-origin tools like curl
    if (!origin || allowed.includes(origin)) cb(null, true);
    else cb(new Error("Not allowed by CORS"));
  },
  credentials: true
}));

//For serving static files
app.use(express.static(path.join(__dirname, 'public')));
app.use(cookieParser())

const problemRouter = require('./Router/ProblemRouter')
const userRouter = require('./Router/userRouter')
const submissionRouter = require('./Router/SubmissionRouter')
const contestRouter = require('./Router/ContestRouter')

app.use('/api/v1/problems' , problemRouter)
app.use('/api/v1/users' , userRouter)
app.use('/api/v1/submissions' , submissionRouter)
app.use('/api/v1/contests' , contestRouter)
app.use((req , res , next) => {

    console.log(req.originalUrl);
    
    const err = new AppError("This route doesnt exist" , 404);
    next(err)
})
app.use(globalErrorHandler)

module.exports = app;

