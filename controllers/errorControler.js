

const logger = require('../utils/logger');

sendDevError = (err , req , res) => {

     // Return Error message when api url was requested
     if(req.originalUrl.startsWith('/api')) {
     res.status(err.statusCode).json({
         status : err.status ,
         message : err.message ,
         error : err ,
         stackTrace : err.stack

     })
    }
    // Render the error message page when encountered while viewing the pages
    else {

      res.status(err.statusCode).render('error' , {
            title : "Something Went Wrong" ,
            msg : err.message
      })

    }

}
 sendProdError = (err , req , res) => {

    res.status(err.statusCode).json({
         status : err.status ,
         message : err.message ,
     })

 }

 invalidIdError = (err) => {
       err.status = "failed"
       err.message = `The ID ${err.value} is invalid`
       err.statusCode = 500
       
 }

 JsonWebTokenError = (err) => {
      err.status = "failed"
      err.message = "The given JWT token is invalid"
      err.statusCode = 401
 }

 TokenExpiredError = (err) => {
      
    err.status = "failed"
      err.message = "The given JWT token has expired !! Please login again"
      err.statusCode = 401
 }

module.exports = (err , req , res , next ) => {
    
    err.statusCode = err.statusCode || 500;
    err.status = err.status || 'error'
    
    let error = Object.create(err)
    error.url = req.url;
    if(err.name && err.name.includes("CastError"))invalidIdError(error)
    if(err.name && err.name.includes("JsonWebTokenError"))JsonWebTokenError(error)
    if(err.name && err.name.includes("TokenExpiredError"))TokenExpiredError(error)

    // Centralized structured logging
    logger.error(
      {
        statusCode: error.statusCode,
        status: error.status,
        message: error.message,
        stack: error.stack,
        url: req.originalUrl,
        method: req.method,
        userId: req.user ? req.user._id : undefined,
      },
      'Global error handler caught an error',
    );
     
   if(process.env.NODE_ENV && process.env.NODE_ENV.includes("development"))sendDevError(error , req ,res)
   else sendProdError(error , req , res)

}